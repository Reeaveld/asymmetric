// ============================================================================
// News Collector Service
// Aggregates financial news from Indonesian RSS feeds and Zapi corporate calendar
// Sources: Bisnis.com, CNBC Indonesia, Kontan.co.id, IDN Financials, IDX Channel
// ============================================================================

import { getDb, upsertNewsArticle } from '../db/connection';
import type { NewsCategory } from '../data-sources/types';

// --- RSS Source Configuration ---

interface RssSource {
  name: string;
  feedUrl: string;
  tier: 1 | 2 | 3;   // credibility tier: 1 = highest
  category: string;   // default category
}

const RSS_SOURCES: RssSource[] = [
  {
    name: 'Bisnis.com',
    feedUrl: 'https://www.bisnis.com/rss/market',
    tier: 1,
    category: 'Pasar Modal',
  },
  {
    name: 'CNBC Indonesia',
    feedUrl: 'https://www.cnbcindonesia.com/market/rss',
    tier: 1,
    category: 'Market',
  },
  {
    name: 'Kontan.co.id',
    feedUrl: 'https://www.kontan.co.id/rss/investasi',
    tier: 1,
    category: 'Investasi',
  },
  {
    name: 'IDN Financials',
    feedUrl: 'https://www.idnfinancials.com/rss',
    tier: 2,
    category: 'Corporate',
  },
  {
    name: 'IDX Channel',
    feedUrl: 'https://www.idxchannel.com/rss/saham',
    tier: 2,
    category: 'Saham',
  },
  {
    name: 'Investor Daily',
    feedUrl: 'https://investor.id/rss/market-and-corporate',
    tier: 1,
    category: 'Corporate',
  },
  {
    name: 'Katadata Financial',
    feedUrl: 'https://katadata.co.id/rss/finansial',
    tier: 2,
    category: 'Finansial',
  },
];

// --- Stock Ticker Extraction ---

// Common Indonesian stock tickers are 4 uppercase letters
// We also maintain a list of known ISSI tickers to reduce false positives
const TICKER_REGEX = /\b([A-Z]{4})\b/g;

// Words that look like tickers but aren't
const TICKER_BLACKLIST = new Set([
  'RUPS', 'IHSG', 'ISSI', 'IDXG', 'BUMN', 'BKPM', 'APBN', 'APBD',
  'DPRD', 'KSSK', 'EMAS', 'OPEC', 'ASII', 'FIFA', 'NATO', 'UMKM',
  'EURO', 'ASIA', 'EMEA', 'CPNS', 'PPKM', 'HTTP', 'HTML', 'JSON',
  'NULL', 'TRUE', 'FACE', 'UBER', 'META', 'BETA', 'BANK', 'FUND',
  'BOND', 'CASH', 'DEBT', 'EDIT', 'FILE', 'GOLD', 'HALF', 'IDEA',
  'ITEM', 'JOIN', 'KEEP', 'LAND', 'LOAN', 'MAKE', 'NAME', 'OPEN',
  'PAID', 'RATE', 'SALE', 'TAKE', 'UNIT', 'VERY', 'WEEK', 'YEAR',
  'ZERO', 'PLUS', 'RIIL', 'NETT', 'FULL', 'DARI', 'YANG', 'PADA',
  'HARI', 'OLEH', 'JUTA', 'SAAT', 'BAIK', 'AKAN', 'BISA', 'JADI',
  'NAIK', 'TURUN',
]);

import { isOfficialDesStock } from './des-universe';

/**
 * Extract stock ticker codes from text.
 * Strictly validates against official DES 2026 ground truth list (622 stocks).
 * AMMN, AFPI, and non-DES entities are rejected and logged.
 */
function extractStockCodes(text: string): string[] {
  const matches = text.match(TICKER_REGEX) || [];
  const codes = new Set<string>();

  for (const match of matches) {
    const upper = match.toUpperCase();
    if (!TICKER_BLACKLIST.has(upper) && upper.length === 4) {
      if (isOfficialDesStock(upper)) {
        codes.add(upper);
      } else {
        console.log(`[NewsCollector] entitas ditolak — tidak terdaftar di DES: ${upper}`);
      }
    }
  }

  return Array.from(codes);
}

// --- News Category Classification ---

const CATEGORY_KEYWORDS: Record<NewsCategory, string[]> = {
  corporate_action: [
    'rights issue', 'right issue', 'buyback', 'beli kembali', 'akuisisi',
    'merger', 'stock split', 'reverse stock', 'dividen', 'RUPS', 'RUPST',
    'RUPSLB', 'tender offer', 'delisting', 'relisting', 'IPO', 'secondary offering',
    'private placement', 'penerbitan saham', 'konversi', 'waran',
  ],
  earnings: [
    'laba bersih', 'rugi bersih', 'pendapatan', 'revenue', 'laporan keuangan',
    'kuartal', 'semester', 'tahunan', 'earnings', 'profit', 'loss',
    'EPS', 'EBITDA', 'margin', 'pertumbuhan laba', 'penurunan laba',
  ],
  management: [
    'direksi', 'komisaris', 'direktur utama', 'CEO', 'CFO', 'presiden direktur',
    'pergantian manajemen', 'pengunduran diri', 'pengangkatan', 'guidance',
    'prospek', 'target', 'strategi', 'rencana bisnis',
  ],
  macro: [
    'suku bunga', 'BI rate', 'inflasi', 'GDP', 'PDB', 'kurs', 'rupiah',
    'dollar', 'federal reserve', 'the fed', 'fiskal', 'moneter',
    'APBN', 'obligasi', 'SBN', 'SUN',
  ],
  sector: [
    'sektor', 'industri', 'komoditas', 'batu bara', 'CPO', 'nikel',
    'emas', 'minyak', 'gas', 'telekomunikasi', 'perbankan', 'properti',
    'consumer', 'infrastruktur', 'teknologi', 'kesehatan',
  ],
  regulatory: [
    'OJK', 'regulasi', 'peraturan', 'kebijakan', 'perizinan', 'sanksi',
    'denda', 'suspensi', 'UMA', 'unusual market activity', 'BEI',
    'bursa efek', 'larangan', 'moratorium',
  ],
  other: [],
};

/**
 * Classify a news article into a category based on keyword matching
 */
function classifyCategory(title: string, snippet: string): NewsCategory {
  const text = `${title} ${snippet}`.toLowerCase();

  let bestCategory: NewsCategory = 'other';
  let bestScore = 0;

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (category === 'other') continue;

    let score = 0;
    for (const keyword of keywords) {
      if (text.includes(keyword.toLowerCase())) {
        score++;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestCategory = category as NewsCategory;
    }
  }

  return bestCategory;
}

// --- RSS Parsing ---

interface ParsedRssItem {
  title: string;
  link: string;
  pubDate: string;
  description: string;
}

/**
 * Parse RSS/XML feed content into structured items
 * Uses basic regex parsing to avoid XML library dependency
 */
function parseRssXml(xml: string): ParsedRssItem[] {
  const items: ParsedRssItem[] = [];

  // Match <item>...</item> blocks
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let itemMatch;

  while ((itemMatch = itemRegex.exec(xml)) !== null) {
    const itemXml = itemMatch[1];

    const title = extractXmlTag(itemXml, 'title');
    const link = extractXmlTag(itemXml, 'link');
    const pubDate = extractXmlTag(itemXml, 'pubDate');
    const description = extractXmlTag(itemXml, 'description');

    if (title && link) {
      items.push({
        title: cleanHtml(title),
        link: link.trim(),
        pubDate: pubDate || new Date().toISOString(),
        description: cleanHtml(description || '').slice(0, 500),
      });
    }
  }

  return items;
}

/**
 * Extract content from an XML tag
 */
function extractXmlTag(xml: string, tag: string): string {
  // Try CDATA first
  const cdataRegex = new RegExp(`<${tag}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`, 'i');
  const cdataMatch = xml.match(cdataRegex);
  if (cdataMatch) return cdataMatch[1];

  // Try regular content
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
  const match = xml.match(regex);
  return match ? match[1] : '';
}

/**
 * Strip HTML tags and decode entities
 */
function cleanHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse date string from RSS feed into ISO format
 */
function parseRssDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) {
      return new Date().toISOString();
    }
    return d.toISOString();
  } catch {
    return new Date().toISOString();
  }
}

// --- Main Collection Functions ---

export interface CollectionResult {
  source: string;
  articlesFound: number;
  articlesInserted: number;
  errors: string[];
}

/**
 * Collect news from all configured RSS sources
 * Returns collection results per source
 */
export async function collectAllNews(): Promise<{
  totalFound: number;
  totalInserted: number;
  results: CollectionResult[];
}> {
  const results: CollectionResult[] = [];
  let totalFound = 0;
  let totalInserted = 0;

  console.log(`[NewsCollector] Starting collection from ${RSS_SOURCES.length} sources (DES 2026 ground truth active)...`);

  for (const source of RSS_SOURCES) {
    const result = await collectFromRss(source);
    results.push(result);
    totalFound += result.articlesFound;
    totalInserted += result.articlesInserted;

    // Small delay between sources to be polite
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.log(
    `[NewsCollector] Collection complete. Found: ${totalFound}, Inserted: ${totalInserted}`
  );

  return { totalFound, totalInserted, results };
}

/**
 * Collect news from a single RSS source
 */
async function collectFromRss(source: RssSource): Promise<CollectionResult> {
  const result: CollectionResult = {
    source: source.name,
    articlesFound: 0,
    articlesInserted: 0,
    errors: [],
  };

  try {
    console.log(`[NewsCollector] Fetching RSS from ${source.name}...`);

    const response = await fetch(source.feedUrl, {
      headers: {
        'User-Agent': 'ISSI-Asymmetric-Bet-Analyzer/1.0 (RSS Reader)',
        'Accept': 'application/rss+xml, application/xml, text/xml, */*',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      result.errors.push(`HTTP ${response.status}: ${response.statusText}`);
      console.warn(`[NewsCollector] ${source.name} returned HTTP ${response.status}`);
      return result;
    }

    const xml = await response.text();
    const items = parseRssXml(xml);
    result.articlesFound = items.length;

    if (items.length === 0) {
      console.log(`[NewsCollector] ${source.name}: No articles found in feed`);
      return result;
    }

    // Store in database
    const db = getDb();
    const upsert = upsertNewsArticle(db);

    const transaction = db.transaction(() => {
      for (const item of items) {
        const stockCodes = extractStockCodes(`${item.title} ${item.description}`);
        const category = classifyCategory(item.title, item.description);

        try {
          upsert.run({
            title: item.title,
            source: source.name,
            url: item.link,
            published_at: parseRssDate(item.pubDate),
            snippet: item.description.slice(0, 200),
            stock_codes_json: JSON.stringify(stockCodes),
            category,
          });
          result.articlesInserted++;
        } catch (err) {
          // Duplicate URL — expected, skip silently
          if (!(err instanceof Error && err.message.includes('UNIQUE'))) {
            result.errors.push(`Insert error: ${err}`);
          }
        }
      }
    });

    transaction();

    console.log(
      `[NewsCollector] ${source.name}: ${result.articlesFound} found, ${result.articlesInserted} new`
    );
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    result.errors.push(errMsg);
    console.error(`[NewsCollector] ${source.name} failed: ${errMsg}`);
  }

  return result;
}

/**
 * Collect corporate actions from Zapi calendar endpoint
 */
export async function collectCorporateActions(): Promise<CollectionResult> {
  const result: CollectionResult = {
    source: 'Zapi Calendar',
    articlesFound: 0,
    articlesInserted: 0,
    errors: [],
  };

  try {
    // Dynamic import to avoid circular dependency
    const { getAdapterManager } = await import('../data-sources/adapter-manager');
    const adapter = getAdapterManager();

    // Get the underlying Zapi adapter for calendar access
    // The calendar endpoint returns corporate events
    const zapiModule = await import('../data-sources/zapi-adapter');
    const zapi = new zapiModule.ZapiAdapter();

    try {
      const calendarData = await zapi.getCalendar(undefined, 'm');

      if (calendarData && typeof calendarData === 'object') {
        const events = Array.isArray(calendarData) ? calendarData :
          (calendarData as Record<string, unknown>).data as Record<string, unknown>[] || [];

        const db = getDb();
        const upsert = upsertNewsArticle(db);

        for (const event of events) {
          if (!event || typeof event !== 'object') continue;

          const e = event as Record<string, string>;
          const title = e.title || e.name || e.event || '';
          const stockCode = e.code || e.stockCode || '';

          if (!title) continue;

          result.articlesFound++;

          try {
            upsert.run({
              title: `[Corporate Action] ${stockCode ? stockCode + ': ' : ''}${title}`,
              source: 'IDX Calendar (via Zapi)',
              url: `https://idx.co.id/calendar/${e.date || Date.now()}/${stockCode || 'event'}`,
              published_at: e.date ? new Date(e.date).toISOString() : new Date().toISOString(),
              snippet: e.description || title,
              stock_codes_json: stockCode ? JSON.stringify([stockCode]) : '[]',
              category: 'corporate_action',
            });
            result.articlesInserted++;
          } catch {
            // Duplicate — skip
          }
        }
      }
    } catch (calErr) {
      // Calendar endpoint might not be available — not critical
      const msg = calErr instanceof Error ? calErr.message : String(calErr);
      result.errors.push(`Calendar fetch failed: ${msg}`);
      console.warn(`[NewsCollector] Zapi Calendar failed: ${msg}`);

      // Suppress unused variable warning
      void adapter;
    }
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    result.errors.push(errMsg);
    console.error(`[NewsCollector] Corporate actions collection failed: ${errMsg}`);
  }

  return result;
}

/**
 * Get source credibility tier (1 = highest, 3 = lowest)
 */
export function getSourceTier(sourceName: string): number {
  const source = RSS_SOURCES.find(s => s.name === sourceName);
  return source?.tier || 3;
}

/**
 * Get all configured RSS source names
 */
export function getConfiguredSources(): string[] {
  return RSS_SOURCES.map(s => s.name);
}
