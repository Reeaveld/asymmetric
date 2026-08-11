// ============================================================================
// Narrative Analyzer Service — LLM Layer 4
// Uses OpenRouter Nemotron API to analyze collected news and generate narrative intelligence
// Scoring: Narrative Strength (0.0–1.0) based on recency, consistency,
// source credibility, and cross-source confirmation
// ============================================================================

import {
  getDb,
  getRecentNewsByStock,
  upsertNarrativeAnalysis,
  getStocksWithRecentNews,
  ensureNarrativeTables,
} from '../db/connection';
import { getSourceTier } from './news-collector';
import { getWibDateString } from '../utils/timezone';
import type {
  NarrativeAnalysis,
  NarrativeCatalyst,
  NarrativeSource,
  NarrativeAge,
  NarrativeDirection,
} from '../data-sources/types';

import { callOpenRouter, DEFAULT_NEMOTRON_MODEL } from './openrouter-client';

const LLM_MODEL_NAME = DEFAULT_NEMOTRON_MODEL;

/**
 * Call OpenRouter Nemotron API with prompt and return text response
 */
async function callOpenRouterNarrative(prompt: string): Promise<string> {
  return callOpenRouter(prompt, DEFAULT_NEMOTRON_MODEL);
}

// --- Narrative Age Classification ---

/**
 * Determine narrative age based on the most recent news article date
 */
function classifyNarrativeAge(articles: Array<{ published_at: string }>): NarrativeAge {
  if (articles.length === 0) return 'stale';

  const now = Date.now();
  const sortedDates = articles
    .map(a => new Date(a.published_at).getTime())
    .sort((a, b) => b - a);

  const newestMs = sortedDates[0];
  const hoursAgo = (now - newestMs) / (1000 * 60 * 60);

  if (hoursAgo < 24) return 'breaking';
  if (hoursAgo < 72) return 'fresh';       // 1-3 days
  if (hoursAgo < 168) return 'recent';      // 3-7 days
  if (hoursAgo < 336) return 'aging';       // 7-14 days
  return 'stale';                           // >14 days
}

// --- Cross-Source Confirmation ---

/**
 * Calculate cross-source confirmation score (0.0 – 1.0)
 * Higher score = more independent sources reporting the same story
 */
function calculateCrossSourceConfirmation(
  articles: Array<{ source: string; title: string }>
): number {
  if (articles.length <= 1) return 0;

  const uniqueSources = new Set(articles.map(a => a.source));
  const sourceCount = uniqueSources.size;

  // Normalize: 1 source = 0, 2 = 0.3, 3 = 0.5, 4 = 0.7, 5+ = 0.9-1.0
  if (sourceCount <= 1) return 0;
  if (sourceCount === 2) return 0.3;
  if (sourceCount === 3) return 0.5;
  if (sourceCount === 4) return 0.7;
  return Math.min(1.0, 0.7 + (sourceCount - 4) * 0.1);
}

// --- Source Credibility ---

/**
 * Calculate average source credibility (0.0 – 1.0)
 * Based on configured tier of each source
 */
function calculateSourceCredibility(
  articles: Array<{ source: string }>
): number {
  if (articles.length === 0) return 0;

  let totalCredibility = 0;
  for (const article of articles) {
    const tier = getSourceTier(article.source);
    // Tier 1 = 1.0, Tier 2 = 0.7, Tier 3 = 0.4
    switch (tier) {
      case 1: totalCredibility += 1.0; break;
      case 2: totalCredibility += 0.7; break;
      default: totalCredibility += 0.4; break;
    }
  }

  return totalCredibility / articles.length;
}

// --- Recency Score ---

/**
 * Calculate recency score (0.0 – 1.0)
 * Based on how recent the newest article is
 */
function calculateRecencyScore(articles: Array<{ published_at: string }>): number {
  const age = classifyNarrativeAge(articles);
  switch (age) {
    case 'breaking': return 1.0;
    case 'fresh': return 0.8;
    case 'recent': return 0.6;
    case 'aging': return 0.3;
    case 'stale': return 0.1;
  }
}

// --- LLM Prompt Construction ---

/**
 * Build the structured prompt for Gemini to analyze a stock's narrative
 */
function buildAnalysisPrompt(
  stockCode: string,
  articles: Array<{ title: string; source: string; url: string; published_at: string; snippet: string }>
): string {
  const articleList = articles.map((a, i) =>
    `[${i + 1}] "${a.title}" — ${a.source}, ${a.published_at.split('T')[0]}\n    URL: ${a.url}\n    Ringkasan: ${a.snippet}`
  ).join('\n\n');

  return `Kamu adalah analis pasar modal Indonesia yang ahli dalam mengidentifikasi narasi dan katalis pergerakan saham.

Analisis berita-berita berikut terkait saham ${stockCode} dan buatkan ringkasan naratif yang komprehensif.

DAFTAR BERITA:
${articleList}

INSTRUKSI:
1. Buat ringkasan naratif MAKSIMAL 3-4 kalimat yang menjelaskan "cerita" di balik saham ini
2. WAJIB menyebut sumber berita dan tanggal publikasi dalam ringkasan (contoh: "Menurut Bisnis.com (5 Agustus 2026), ...")
3. JANGAN membuat kesimpulan investasi atau rekomendasi beli/jual
4. Identifikasi katalis utama (aksi korporasi, perubahan manajemen, sentimen sektor, dll)
5. Tentukan arah narasi: bullish (positif), bearish (negatif), mixed (campuran), atau neutral

Format respons HARUS berupa JSON valid:
{
  "narrative_summary": "Ringkasan naratif 3-4 kalimat dengan rujukan sumber dan tanggal...",
  "narrative_direction": "bullish" | "bearish" | "mixed" | "neutral",
  "catalysts": [
    {
      "type": "nama_tipe_katalis",
      "description": "Deskripsi singkat katalis",
      "impact": "high" | "medium" | "low",
      "direction": "positive" | "negative" | "neutral"
    }
  ],
  "consistency_score": 0.0-1.0
}

PENTING:
- consistency_score = seberapa konsisten arah semua berita (1.0 = semua searah, 0.0 = kontradiktif)
- JANGAN merekomendasikan aksi investasi
- SELALU sebutkan sumber dan tanggal dalam narrative_summary
- Gunakan bahasa Indonesia yang formal dan profesional`;
}

// --- Main Analysis Functions ---

interface LlmAnalysisResult {
  narrative_summary: string;
  narrative_direction: NarrativeDirection;
  catalysts: NarrativeCatalyst[];
  consistency_score: number;
}

/**
 * Analyze a single stock's narrative using LLM
 */
export async function analyzeStockNarrative(
  stockCode: string,
  stockName?: string
): Promise<NarrativeAnalysis | null> {
  const db = getDb();
  ensureNarrativeTables(db);

  // Dynamically collect targeted news from Google News RSS to complement general feed
  // Optimization: Skip targeted network fetch if we already have fresh articles in the DB (saves avg 661ms per stock)
  let skipFetch = false;
  try {
    const freshArticles = getRecentNewsByStock(db, stockCode, 1); // Last 24 hours
    if (freshArticles.length >= 3) {
      console.log(`[NarrativeAnalyzer] ${stockCode} already has ${freshArticles.length} fresh articles in DB. Skipping Google News RSS fetch.`);
      skipFetch = true;
    }
  } catch {
    // Ignore error, fallback to normal fetch
  }

  if (!skipFetch) {
    try {
      const { collectNewsForStock } = await import('./news-collector');
      await collectNewsForStock(stockCode);
    } catch (err) {
      console.warn(`[NarrativeAnalyzer] Targeted news collection failed for ${stockCode}:`, err);
    }
  }

  // Get recent news for this stock
  const rawArticles = getRecentNewsByStock(db, stockCode, 14);

  if (rawArticles.length === 0) {
    console.log(`[NarrativeAnalyzer] ${stockCode}: No recent news found, skipping`);
    return null;
  }

  const articles = rawArticles.map(a => ({
    title: a.title as string,
    source: a.source as string,
    url: a.url as string,
    published_at: a.published_at as string,
    snippet: a.snippet as string || '',
  }));

  console.log(`[NarrativeAnalyzer] ${stockCode}: Analyzing ${articles.length} articles...`);

  // Calculate component scores
  const recencyScore = calculateRecencyScore(articles);
  const crossSource = calculateCrossSourceConfirmation(articles);
  const credibility = calculateSourceCredibility(articles);
  const narrativeAge = classifyNarrativeAge(articles);

  // Call LLM for narrative analysis
  let llmResult: LlmAnalysisResult | null = null;
  let llmFailed = false;
  let llmErrorMsg = '';

  try {
    const prompt = buildAnalysisPrompt(stockCode, articles);
    const llmResponse = await callOpenRouterNarrative(prompt);

    // Parse JSON response from LLM
    try {
      llmResult = JSON.parse(llmResponse) as LlmAnalysisResult;
    } catch {
      // Try to extract JSON from the response if it's wrapped in markdown
      const jsonMatch = llmResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        llmResult = JSON.parse(jsonMatch[0]) as LlmAnalysisResult;
      } else {
        throw new Error('Could not parse LLM response as JSON');
      }
    }
  } catch (error) {
    llmFailed = true;
    llmErrorMsg = error instanceof Error ? error.message : String(error);
    console.error(`[NarrativeAnalyzer] ${stockCode}: LLM analysis failed: ${llmErrorMsg}`);
  }

function sanitizeLlmError(msg: string): string {
  if (!msg) return 'Layanan analisis narasi sedang tidak tersedia.';
  const lower = msg.toLowerCase();
  if (lower.includes('429') || lower.includes('quota') || lower.includes('ratelimit') || lower.includes('rate limit') || lower.includes('exhausted')) {
    return 'Layanan analisis narasi sedang sibuk (Rate limit tercapai). Silakan coba beberapa saat lagi.';
  }
  if (lower.includes('key') || lower.includes('apikey') || lower.includes('unauthorized') || lower.includes('401')) {
    return 'Layanan analisis narasi belum terkonfigurasi secara lengkap.';
  }
  return 'Analisis narasi tertunda sementara.';
}

  // Calculate final Narrative Strength score (0.0 – 1.0)
  // If LLM failed, narrativeStrength is NULL (no fake scores)
  let narrativeStrength: number | null = null;
  if (llmResult && !llmFailed && typeof llmResult.consistency_score === 'number') {
    narrativeStrength = Math.round((
      recencyScore * 0.25 +
      llmResult.consistency_score * 0.25 +
      credibility * 0.25 +
      crossSource * 0.25
    ) * 100) / 100;
  }

  // Build source list
  const sources: NarrativeSource[] = articles.map(a => ({
    title: a.title,
    source: a.source,
    url: a.url,
    publishedAt: a.published_at,
  }));

  const narrativeSummary = llmResult
    ? llmResult.narrative_summary
    : `Terdapat ${articles.length} berita terbaru terkait ${stockCode}. ` +
      `Sumber: ${[...new Set(articles.map(a => a.source))].join(', ')}. ` +
      `Berita terbaru: "${articles[0].title}" (${articles[0].source}, ${articles[0].published_at.split('T')[0]}). ` +
      `${sanitizeLlmError(llmErrorMsg)}`;

  const analysis: NarrativeAnalysis = {
    code: stockCode,
    name: stockName || stockCode,
    date: getWibDateString(),
    narrativeStrength,
    narrativeSummary,
    narrativeDirection: llmResult ? llmResult.narrative_direction : null,
    catalysts: llmResult ? (llmResult.catalysts || []).map(c => ({
      type: c.type || 'other',
      description: c.description || '',
      impact: c.impact || 'medium',
      direction: c.direction || 'neutral',
    })) : [],
    sources,
    narrativeAge,
    crossSourceConfirmation: crossSource,
    llmModel: LLM_MODEL_NAME,
    analyzedAt: new Date().toISOString(),
    llmFailed,
  };

  // Save to database
  const upsert = upsertNarrativeAnalysis(db);
  upsert.run({
    stock_code: analysis.code,
    date: analysis.date,
    stock_name: analysis.name,
    narrative_strength: analysis.narrativeStrength,
    narrative_summary: analysis.narrativeSummary,
    narrative_direction: analysis.narrativeDirection || 'neutral',
    catalysts_json: JSON.stringify(analysis.catalysts),
    sources_json: JSON.stringify(analysis.sources),
    narrative_age: analysis.narrativeAge,
    cross_source_confirmation: analysis.crossSourceConfirmation,
    llm_model: analysis.llmModel,
  });

  console.log(
    `[NarrativeAnalyzer] ${stockCode}: Strength=${analysis.narrativeStrength ?? 'NULL'}, ` +
    `Direction=${analysis.narrativeDirection ?? 'NULL'}, Age=${analysis.narrativeAge}, Failed=${llmFailed}`
  );

  return analysis;
}

/**
 * Analyze narratives for all stocks with recent news
 * This is the main batch analysis function
 */
export async function analyzeAllNarratives(
  specificCodes?: string[],
  onProgress?: (completed: number, total: number, current: string) => void
): Promise<{
  analyzed: number;
  skipped: number;
  failed: number;
  results: NarrativeAnalysis[];
}> {
  const db = getDb();
  ensureNarrativeTables(db);

  // Determine which stocks to analyze
  let stockCodes: string[];
  if (specificCodes && specificCodes.length > 0) {
    stockCodes = specificCodes;
  } else {
    // Only analyze stocks that have recent news (saves LLM costs)
    stockCodes = getStocksWithRecentNews(db, 14);
  }

  console.log(`[NarrativeAnalyzer] Starting batch analysis for ${stockCodes.length} stocks...`);

  let analyzed = 0;
  let skipped = 0;
  let failed = 0;
  const results: NarrativeAnalysis[] = new Array(stockCodes.length);

  // Get stock names from company_profiles if available
  const stockNames = new Map<string, string>();
  try {
    const profiles = db.prepare(
      'SELECT stock_code, name FROM company_profiles'
    ).all() as { stock_code: string; name: string }[];
    for (const p of profiles) {
      stockNames.set(p.stock_code, p.name);
    }
  } catch {
    // company_profiles might not exist yet
  }

  // Setup concurrency pool workers
  const concurrency = parseInt(process.env.NARRATIVE_CONCURRENCY || '3', 10);
  let index = 0;

  async function worker() {
    while (true) {
      // Get the next index atomically
      const myIndex = index++;
      if (myIndex >= stockCodes.length) {
        break;
      }

      const code = stockCodes[myIndex];
      if (onProgress) {
        onProgress(myIndex, stockCodes.length, code);
      }

      try {
        const result = await analyzeStockNarrative(code, stockNames.get(code));
        if (result) {
          results[myIndex] = result;
          if (result.llmFailed) {
            failed++;
          } else {
            analyzed++;
          }
        } else {
          skipped++;
        }
      } catch (error) {
        failed++;
        console.error(
          `[NarrativeAnalyzer] ${code}: Failed — ${error instanceof Error ? error.message : error}`
        );
      }

      // Add a tiny rate limit spacing between starting requests (e.g. 500ms)
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  // Spawn parallel worker promises
  const workers = Array.from({ length: Math.min(concurrency, stockCodes.length) }, () => worker());
  await Promise.all(workers);

  // Filter out empty slots
  const filteredResults = results.filter(Boolean);

  console.log(
    `[NarrativeAnalyzer] Batch complete. Analyzed: ${analyzed}, Skipped: ${skipped}, Failed: ${failed}`
  );

  return { analyzed, skipped, failed, results: filteredResults };
}

/**
 * Calculate the narrative contribution to Asymmetric Score confidence weight.
 * Returns a value between 0 and 0.15 (15% max contribution).
 *
 * IMPORTANT: This is an ADDITIVE component to the existing confidenceWeight.
 * The narrative score alone NEVER determines investment decisions —
 * it must be cross-validated with fundamental, bandarmology, and technical scores.
 */
export function calculateNarrativeConfidenceContribution(
  narrativeStrength: number | null
): number {
  if (narrativeStrength === null || narrativeStrength === undefined) return 0;

  // Clamp to valid range
  const clamped = Math.max(0, Math.min(1, narrativeStrength));

  // Max contribution: 15% of confidence weight
  return Math.round(clamped * 0.15 * 1000) / 1000;
}
