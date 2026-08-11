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
    name: 'CNBC Indonesia Market',
    feedUrl: 'https://www.cnbcindonesia.com/market/rss',
    tier: 1,
    category: 'sector',
  },
  {
    name: 'CNBC Indonesia News',
    feedUrl: 'https://www.cnbcindonesia.com/news/rss',
    tier: 1,
    category: 'macro',
  },
  {
    name: 'CNN Indonesia Ekonomi',
    feedUrl: 'https://www.cnnindonesia.com/ekonomi/rss',
    tier: 1,
    category: 'macro',
  },
  {
    name: 'Detik Finance',
    feedUrl: 'https://finance.detik.com/rss',
    tier: 1,
    category: 'sector',
  },
  {
    name: 'Katadata Finansial',
    feedUrl: 'https://katadata.co.id/rss/finansial',
    tier: 2,
    category: 'macro',
  },
  {
    name: 'Antara News Ekonomi',
    feedUrl: 'https://www.antaranews.com/rss/ekonomi',
    tier: 1,
    category: 'sector',
  },
  {
    name: 'Sindo Ekbis',
    feedUrl: 'https://ekbis.sindonews.com/rss',
    tier: 2,
    category: 'corporate_action',
  },
  {
    name: 'Republika Ekonomi',
    feedUrl: 'https://www.republika.co.id/rss/ekonomi',
    tier: 2,
    category: 'macro',
  },
  {
    name: 'IDX Channel',
    feedUrl: 'https://www.idxchannel.com/rss',
    tier: 2,
    category: 'sector',
  },
  {
    name: 'Bisnis.com Market',
    feedUrl: 'https://market.bisnis.com/rss',
    tier: 1,
    category: 'sector',
  },
  {
    name: 'Kontan Investasi',
    feedUrl: 'https://investasi.kontan.co.id/rss',
    tier: 1,
    category: 'sector',
  },
  {
    name: 'Investor Daily Market',
    feedUrl: 'https://investor.id/rss/market-update',
    tier: 2,
    category: 'sector',
  },
  {
    name: 'Google News Saham',
    feedUrl: 'https://news.google.com/rss/search?q=saham+OR+bei+OR+idx&hl=id&gl=ID&ceid=ID:id',
    tier: 2,
    category: 'macro',
  },
];

// --- Stock Ticker Extraction ---

// Common Indonesian stock tickers are 4 uppercase letters
// We also maintain a list of known ISSI tickers to reduce false positives
const TICKER_REGEX = /\b([A-Z]{4})\b/g;

// Words that look like 4-letter tickers but are common words/abbreviations
const TICKER_BLACKLIST = new Set([
  'RUPS', 'IHSG', 'ISSI', 'IDXG', 'BUMN', 'BKPM', 'APBN', 'APBD',
  'DPRD', 'KSSK', 'EMAS', 'OPEC', 'FIFA', 'NATO', 'UMKM',
  'EURO', 'ASIA', 'EMEA', 'CPNS', 'PPKM', 'HTTP', 'HTML', 'JSON',
  'NULL', 'TRUE', 'FACE', 'UBER', 'META', 'BETA', 'FUND',
  'BOND', 'CASH', 'DEBT', 'EDIT', 'FILE', 'GOLD', 'HALF', 'IDEA',
  'ITEM', 'JOIN', 'KEEP', 'LAND', 'LOAN', 'MAKE', 'NAME', 'OPEN',
  'PAID', 'RATE', 'SALE', 'TAKE', 'UNIT', 'VERY', 'WEEK', 'YEAR',
  'ZERO', 'PLUS', 'RIIL', 'NETT', 'FULL', 'DARI', 'YANG', 'PADA',
  'HARI', 'OLEH', 'JUTA', 'SAAT', 'BAIK', 'AKAN', 'BISA', 'JADI',
  'NAIK', 'TURUN',
]);

// Mapping of common Indonesian company names/keywords to official DES ticker symbols
const COMPANY_NAME_MAP: Array<{ keyword: RegExp; code: string }> = [
  { keyword: /sentul\s+city/i, code: 'BKSL' },
  { keyword: /telkom\b|telekomunikasi\s+indonesia/i, code: 'TLKM' },
  { keyword: /astra\s+international\b/i, code: 'ASII' },
  { keyword: /astra\s+agro/i, code: 'AALI' },
  { keyword: /indofood\s+cbp/i, code: 'ICBP' },
  { keyword: /indofood\s+sukses|indofood\b/i, code: 'INDF' },
  { keyword: /unilever/i, code: 'UNVR' },
  { keyword: /adaro\b|alamtri/i, code: 'ADRO' },
  { keyword: /aneka\s+tambang\b|antam\b/i, code: 'ANTM' },
  { keyword: /bank\s+syariah\s+indonesia|bsi\b/i, code: 'BRIS' },
  { keyword: /btpn\s+syariah/i, code: 'BTPS' },
  { keyword: /bank\s+aladin/i, code: 'BANK' },
  { keyword: /sumber\s+alfaria|alfamart/i, code: 'AMRT' },
  { keyword: /kalbe\s+farma|kalbe\b/i, code: 'KLBF' },
  { keyword: /perusahaan\s+gas\s+negara|pgn\b/i, code: 'PGAS' },
  { keyword: /bukit\s+asam/i, code: 'PTBA' },
  { keyword: /sido\s+muncul/i, code: 'SIDO' },
  { keyword: /merdeka\s+copper/i, code: 'MDKA' },
  { keyword: /bumi\s+resources\s+minerals/i, code: 'BRMS' },
  { keyword: /bumi\s+resources/i, code: 'BUMI' },
  { keyword: /medco\s+energi/i, code: 'MEDC' },
  { keyword: /charoen\s+pokphand/i, code: 'CPIN' },
  { keyword: /japfa\s+comfeed/i, code: 'JPFA' },
  { keyword: /semen\s+indonesia/i, code: 'SMGR' },
  { keyword: /indocement/i, code: 'INTP' },
  { keyword: /timah\b/i, code: 'TINS' },
  { keyword: /elnusa/i, code: 'ELSA' },
];

import { isOfficialDesStock } from './des-universe';

/**
 * Extract stock ticker codes from text.
 * Strictly validates against official DES 2026 ground truth list (622 stocks).
 * AMMN, AFPI, and non-DES entities are rejected and logged.
 */
function extractStockCodes(text: string): string[] {
  const codes = new Set<string>();

  // 1. Match company name aliases
  for (const item of COMPANY_NAME_MAP) {
    if (item.keyword.test(text)) {
      if (isOfficialDesStock(item.code)) {
        codes.add(item.code);
      }
    }
  }

  // 2. Match 4-letter uppercase tickers
  const matches = text.match(TICKER_REGEX) || [];
  for (const match of matches) {
    const upper = match.toUpperCase();
    if (!TICKER_BLACKLIST.has(upper) && upper.length === 4) {
      if (isOfficialDesStock(upper)) {
        codes.add(upper);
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
 * Supports both RSS <item> and Atom <entry> elements
 */
function parseRssXml(xml: string): ParsedRssItem[] {
  const items: ParsedRssItem[] = [];

  // Match <item>...</item> or <entry>...</entry> blocks
  const blockRegex = /<(item|entry)[^>]*>([\s\S]*?)<\/\1>/gi;
  let match;

  while ((match = blockRegex.exec(xml)) !== null) {
    const blockXml = match[2];

    const title = extractXmlTag(blockXml, 'title');
    let link = extractXmlTag(blockXml, 'link');

    // If link tag is self-closing Atom style: <link href="..." />
    if (!link || link.trim() === '') {
      const hrefMatch = blockXml.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (hrefMatch) {
        link = hrefMatch[1];
      }
    }

    const pubDate = extractXmlTag(blockXml, 'pubDate') ||
      extractXmlTag(blockXml, 'published') ||
      extractXmlTag(blockXml, 'updated') ||
      extractXmlTag(blockXml, 'dc:date');

    const description = extractXmlTag(blockXml, 'description') ||
      extractXmlTag(blockXml, 'summary') ||
      extractXmlTag(blockXml, 'content');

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
  const overallStartTime = Date.now();

  console.log(`[NewsCollector] Starting collection from ${RSS_SOURCES.length} sources (DES 2026 ground truth active)...`);

  // Concurrency pool for RSS feeds (limit to 4 concurrent workers)
  const rssConcurrency = 4;
  let rssIndex = 0;
  
  const rssWorkers = Array.from({ length: rssConcurrency }, async () => {
    while (true) {
      const idx = rssIndex++;
      if (idx >= RSS_SOURCES.length) break;
      const source = RSS_SOURCES[idx];

      try {
        const result = await collectFromRss(source);
        results.push(result);
        totalFound += result.articlesFound;
        totalInserted += result.articlesInserted;
      } catch (err) {
        console.error(`[NewsCollector] Failed to collect from ${source.name}:`, err);
      }
      
      // Polite delay between sources per worker
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  });

  await Promise.all(rssWorkers);

  // Call zAPI investing news if API key is valid
  try {
    const zapiResult = await collectZapiNews();
    results.push(zapiResult);
    totalFound += zapiResult.articlesFound;
    totalInserted += zapiResult.articlesInserted;
  } catch (err) {
    console.warn('[NewsCollector] Failed to collect zAPI news:', err);
  }

  // If the total unique articles inserted in this cycle is less than 100,
  // trigger auto-expansion using targeted stock queries from Google News RSS!
  if (totalInserted < 100) {
    console.log(`[NewsCollector] Cycle unique count (${totalInserted}) is below target (100). Expanding search...`);
    try {
      const db = getDb();
      
      // Get all active ISSI stock codes
      const stocks = db.prepare("SELECT stock_code, stock_name FROM issi_constituents WHERE is_active = 1").all() as Array<{ stock_code: string; stock_name: string }>;
      
      if (stocks.length > 0) {
        // Shuffle stocks to vary queries across the universe
        const shuffled = stocks.sort(() => 0.5 - Math.random());
        
        // Expansion Phase 1: Search "KODE_SAHAM saham"
        console.log('[NewsCollector] Expansion Phase 1: Searching ticker-specific news...');
        for (const stock of shuffled) {
          if (totalInserted >= 100) break;
          
          const count = await collectNewsForStock(stock.stock_code);
          totalInserted += count;
          totalFound += count;
          
          if (count > 0) {
            let gnewsRes = results.find(r => r.source === 'Google News (Expanded)');
            if (!gnewsRes) {
              gnewsRes = { source: 'Google News (Expanded)', articlesFound: 0, articlesInserted: 0, errors: [] };
              results.push(gnewsRes);
            }
            gnewsRes.articlesFound += count;
            gnewsRes.articlesInserted += count;
          }

          // Small polite delay
          await new Promise(resolve => setTimeout(resolve, 300));
        }
        
        // Expansion Phase 2: If still below 100, try variations
        if (totalInserted < 100) {
          console.log(`[NewsCollector] Still below 100 (${totalInserted}). Phase 2: Querying variations...`);
          const variations = ['laba', 'dividen', 'kinerja'];
          
          for (const stock of shuffled) {
            if (totalInserted >= 100) break;
            
            for (const varWord of variations) {
              if (totalInserted >= 100) break;
              
              const query = `${stock.stock_code} ${varWord}`;
              const count = await collectNewsForStockWithQuery(query, stock.stock_code);
              totalInserted += count;
              totalFound += count;

              if (count > 0) {
                let gnewsRes = results.find(r => r.source === 'Google News (Expanded)');
                if (!gnewsRes) {
                  gnewsRes = { source: 'Google News (Expanded)', articlesFound: 0, articlesInserted: 0, errors: [] };
                  results.push(gnewsRes);
                }
                gnewsRes.articlesFound += count;
                gnewsRes.articlesInserted += count;
              }
              
              await new Promise(resolve => setTimeout(resolve, 300));
            }
          }
        }
      }
    } catch (expErr) {
      console.warn('[NewsCollector] Auto-expansion failed:', expErr);
    }
  }

  console.log(
    `[NewsCollector] Collection complete. Found: ${totalFound}, Inserted: ${totalInserted}`
  );

  // Save collection stats to app_config
  try {
    const db = getDb();
    const sourceSummary = results.map(r => ({
      source: r.source,
      found: r.articlesFound,
      inserted: r.articlesInserted,
      errors: r.errors,
    }));

    db.prepare("INSERT OR REPLACE INTO app_config (key, value, updated_at) VALUES ('news_last_collected_count', ?, datetime('now'))")
      .run(String(totalInserted));
    db.prepare("INSERT OR REPLACE INTO app_config (key, value, updated_at) VALUES ('news_last_collected_at', ?, datetime('now'))")
      .run(new Date().toISOString());
    db.prepare("INSERT OR REPLACE INTO app_config (key, value, updated_at) VALUES ('news_last_collection_sources', ?, datetime('now'))")
      .run(JSON.stringify(sourceSummary));
    
    console.log('[NewsCollector] Persisted news cycle statistics in app_config.');
  } catch (err) {
    console.warn('[NewsCollector] Failed to save collection stats to DB:', err);
  }

  const overallDuration = Date.now() - overallStartTime;
  console.log(`[NewsCollector] Overall news collection cycle completed in ${(overallDuration / 1000).toFixed(2)}s. Total found: ${totalFound}, unique inserted: ${totalInserted}`);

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
  const startTime = Date.now();

  try {
    console.log(`[NewsCollector] Fetching RSS from ${source.name}...`);

    const response = await fetch(source.feedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/120.0.0.0',
        'Accept': 'application/rss+xml, application/xml, text/xml, */*',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      result.errors.push(`HTTP ${response.status}: ${response.statusText}`);
      console.warn(`[NewsCollector] ${source.name} returned HTTP ${response.status} after ${Date.now() - startTime}ms`);
      return result;
    }

    const xml = await response.text();
    const items = parseRssXml(xml);
    result.articlesFound = items.length;

    if (items.length === 0) {
      console.log(`[NewsCollector] ${source.name}: No articles found in feed (checked in ${Date.now() - startTime}ms)`);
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
          const exists = db.prepare('SELECT 1 FROM news_articles WHERE url = ?').get(item.link);
          upsert.run({
            title: item.title,
            source: source.name,
            url: item.link,
            published_at: parseRssDate(item.pubDate),
            snippet: item.description.slice(0, 200),
            stock_codes_json: JSON.stringify(stockCodes),
            category,
          });
          if (!exists) {
            result.articlesInserted++;
          }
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
            const url = `https://idx.co.id/calendar/${e.date || Date.now()}/${stockCode || 'event'}`;
            const exists = db.prepare('SELECT 1 FROM news_articles WHERE url = ?').get(url);
            upsert.run({
              title: `[Corporate Action] ${stockCode ? stockCode + ': ' : ''}${title}`,
              source: 'IDX Calendar (via Zapi)',
              url,
              published_at: e.date ? new Date(e.date).toISOString() : new Date().toISOString(),
              snippet: e.description || title,
              stock_codes_json: stockCode ? JSON.stringify([stockCode]) : '[]',
              category: 'corporate_action',
            });
            if (!exists) {
              result.articlesInserted++;
            }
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

/**
 * Collect targeted news for a specific stock ticker using Google News RSS search
 */
export async function collectNewsForStock(stockCode: string): Promise<number> {
  const ticker = stockCode.toUpperCase();
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(ticker)}+saham&hl=id&gl=ID`;
  const startTime = Date.now();
  
  try {
    console.log(`[NewsCollector] Fetching targeted news for ${ticker} from Google News RSS...`);
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'application/rss+xml, application/xml, text/xml, */*',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.warn(`[NewsCollector] Google News RSS returned HTTP ${response.status} after ${Date.now() - startTime}ms`);
      return 0;
    }

    const xml = await response.text();
    const items = parseRssXml(xml);
    if (items.length === 0) return 0;

    const db = getDb();
    const upsert = upsertNewsArticle(db);
    let inserted = 0;

    const transaction = db.transaction(() => {
      // Limit to top 8 news items to avoid cluttering and reduce LLM input tokens
      for (const item of items.slice(0, 8)) {
        try {
          const exists = db.prepare('SELECT 1 FROM news_articles WHERE url = ?').get(item.link);
          upsert.run({
            title: item.title,
            source: 'Google News',
            url: item.link,
            published_at: parseRssDate(item.pubDate),
            snippet: item.description.slice(0, 200),
            stock_codes_json: JSON.stringify([ticker]),
            category: classifyCategory(item.title, item.description),
          });
          if (!exists) {
            inserted++;
          }
        } catch (err) {
          // Duplicate URL - expected
        }
      }
    });

    transaction();
    const duration = Date.now() - startTime;
    console.log(`[NewsCollector] Google News RSS: ${items.length} items found, ${inserted} new for ${ticker} in ${duration}ms`);
    return inserted;
  } catch (err) {
    const duration = Date.now() - startTime;
    console.warn(`[NewsCollector] Google News RSS failed for ${ticker} in ${duration}ms:`, err);
    return 0;
  }
}

/**
 * Collect financial news from zAPI finance:investing/news endpoint (if configured)
 */
export async function collectZapiNews(query?: string): Promise<CollectionResult> {
  const result: CollectionResult = {
    source: 'zAPI Investing News',
    articlesFound: 0,
    articlesInserted: 0,
    errors: [],
  };
  const startTime = Date.now();

  const apiKey = process.env.ZAPI_KEY;
  if (!apiKey || apiKey.includes('xxxxxxxx')) {
    result.errors.push('ZAPI_KEY is not configured or is a placeholder.');
    return result;
  }

  try {
    const url = new URL('https://api.zpi.web.id/v1/finance:investing/news');
    if (query) {
      url.searchParams.set('query', query);
    }

    console.log(`[NewsCollector] Fetching news from zAPI: ${url.toString()}...`);
    const response = await fetch(url.toString(), {
      headers: {
        'x-api-key': apiKey,
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status}: ${errText || response.statusText}`);
    }

    const data = await response.json() as any;
    const newsItems = data?.news || [];
    result.articlesFound = newsItems.length;

    if (newsItems.length === 0) {
      console.log(`[NewsCollector] zAPI news: No articles found (checked in ${Date.now() - startTime}ms)`);
      return result;
    }

    const db = getDb();
    const upsert = upsertNewsArticle(db);

    const transaction = db.transaction(() => {
      for (const item of newsItems) {
        if (!item || !item.title || !item.url) continue;
        const snippet = item.description || item.body || item.title;
        const stockCodes = extractStockCodes(`${item.title} ${snippet}`);
        const category = classifyCategory(item.title, snippet);
        const pubDate = item.date || item.published || item.publishedAt || item.publishTime || new Date().toISOString();

        try {
          const exists = db.prepare('SELECT 1 FROM news_articles WHERE url = ?').get(item.url);
          upsert.run({
            title: item.title,
            source: 'Investing.com (via zAPI)',
            url: item.url,
            published_at: parseRssDate(pubDate),
            snippet: snippet.slice(0, 200),
            stock_codes_json: JSON.stringify(stockCodes),
            category,
          });
          if (!exists) {
            result.articlesInserted++;
          }
        } catch (err) {
          if (!(err instanceof Error && err.message.includes('UNIQUE'))) {
            result.errors.push(`Insert error: ${err}`);
          }
        }
      }
    });

    transaction();
    console.log(`[NewsCollector] zAPI News collection completed: ${newsItems.length} items found, ${result.articlesInserted} new in ${Date.now() - startTime}ms`);
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    result.errors.push(errMsg);
    console.warn(`[NewsCollector] zAPI News collection failed after ${Date.now() - startTime}ms: ${errMsg}`);
  }

  return result;
}

/**
 * Collect news for a stock using a custom query string from Google News RSS
 */
export async function collectNewsForStockWithQuery(query: string, stockCode: string): Promise<number> {
  const ticker = stockCode.toUpperCase();
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=id&gl=ID`;
  const startTime = Date.now();
  
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/rss+xml, application/xml, text/xml, */*',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) return 0;

    const xml = await response.text();
    const items = parseRssXml(xml);
    if (items.length === 0) return 0;

    const db = getDb();
    const upsert = upsertNewsArticle(db);
    let inserted = 0;

    const transaction = db.transaction(() => {
      // Limit to top 8 news items
      for (const item of items.slice(0, 8)) {
        try {
          const exists = db.prepare('SELECT 1 FROM news_articles WHERE url = ?').get(item.link);
          upsert.run({
            title: item.title,
            source: 'Google News',
            url: item.link,
            published_at: parseRssDate(item.pubDate),
            snippet: item.description.slice(0, 200),
            stock_codes_json: JSON.stringify([ticker]),
            category: classifyCategory(item.title, item.description),
          });
          if (!exists) {
            inserted++;
          }
        } catch (err) {
          // Duplicate URL - expected
        }
      }
    });

    transaction();
    const duration = Date.now() - startTime;
    console.log(`[NewsCollector] Google News query RSS completed for ${ticker} in ${duration}ms: ${inserted} new articles.`);
    return inserted;
  } catch (err) {
    return 0;
  }
}
