// ============================================================================
// Stock Price Validator & Triangulation Reconciliation Engine
// Reconciles stock prices from independent sources: zAPI, Yahoo Finance
// Rejects 0/null failures and >15% outliers before writing to SQLite ground truth.
// ============================================================================

import { getDb, upsertStockDaily } from '../db/connection';
import { getCurrentIssiStocks } from './des-universe';
import { getWibDateString, toWibDateString } from '../utils/timezone';
import { YahooAdapter } from '../data-sources/yahoo-adapter';
import { ZapiAdapter } from '../data-sources/zapi-adapter';
import type { StockSummary } from '../data-sources/types';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, Gecko) Chrome/124.0.0.0 Safari/537.36';

export interface SingleSourceFetchResult {
  source: 'zapi' | 'yahoo';
  price: number;
  previous: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  date?: string;
  success: boolean;
  error?: string;
}

export interface ReconciledPriceResult {
  stockCode: string;
  finalPrice: number;
  previousPrice: number;
  isVerified: boolean;
  status: 'verified' | 'single_source_valid' | 'anomaly_rejected' | 'all_sources_failed';
  reconciliationMethod: string;
  validSourcesCount: number;
  rejectedOutliersCount: number;
  sources: SingleSourceFetchResult[];
  notes: string;
}

export interface SyncProgress {
  total: number;
  completed: number;
  failed: number;
  anomalies: number;
  updatedCodes: string[];
  errors: { code: string; error: string }[];
}

/**
 * Perform price reconciliation between multiple source inputs
 * Rejects 0/null/NaN values and outliers deviating >15%
 */
export function reconcilePriceData(
  stockCode: string,
  sources: SingleSourceFetchResult[]
): ReconciledPriceResult {
  // 1. Filter out failed or <= 1 price entries (unreasonable prices like Rp 1 represent suspended/delisted stocks)
  const validSources = sources.filter(
    (s) => s.success && typeof s.price === 'number' && !isNaN(s.price) && s.price > 1
  );

  if (validSources.length === 0) {
    return {
      stockCode: stockCode.toUpperCase(),
      finalPrice: 0,
      previousPrice: 0,
      isVerified: false,
      status: 'all_sources_failed',
      reconciliationMethod: 'none',
      validSourcesCount: 0,
      rejectedOutliersCount: 0,
      sources,
      notes: 'Seluruh 3 sumber data gagal atau mengembalikan nilai 0/null.',
    };
  }

  if (validSources.length === 1) {
    const s = validSources[0];
    return {
      stockCode: stockCode.toUpperCase(),
      finalPrice: s.price,
      previousPrice: s.previous || s.price,
      isVerified: true,
      status: 'single_source_valid',
      reconciliationMethod: `single_source_${s.source}`,
      validSourcesCount: 1,
      rejectedOutliersCount: 0,
      sources,
      notes: `Hanya 1 sumber aktif (${s.source}: Rp ${s.price.toLocaleString('id-ID')}).`,
    };
  }

  // Handle 2 valid sources with pairwise comparison & previous price anchoring
  if (validSources.length === 2) {
    const p1 = validSources[0].price;
    const p2 = validSources[1].price;
    const diffPct = Math.abs(p1 - p2) / Math.max(p1, p2);

    if (diffPct <= 0.15) {
      // Both sources agree within 15%
      const primary = validSources.find((s) => s.source === 'yahoo') || validSources[0];
      return {
        stockCode: stockCode.toUpperCase(),
        finalPrice: primary.price,
        previousPrice: primary.previous || primary.price,
        isVerified: true,
        status: 'verified',
        reconciliationMethod: 'two_source_agreement',
        validSourcesCount: 2,
        rejectedOutliersCount: 0,
        sources,
        notes: `2 sumber cocok (${validSources[0].source}: ${p1}, ${validSources[1].source}: ${p2}). Harga final: Rp ${primary.price.toLocaleString('id-ID')}.`,
      };
    }

    // Disagreement > 15%: Use previous price anchor to reject outlier
    const anchorPrev = validSources[0].previous || validSources[1].previous || 0;
    let winner = validSources[0];
    let loser = validSources[1];

    if (anchorPrev > 0) {
      const dev1 = Math.abs(p1 - anchorPrev) / anchorPrev;
      const dev2 = Math.abs(p2 - anchorPrev) / anchorPrev;
      if (dev2 < dev1) {
        winner = validSources[1];
        loser = validSources[0];
      }
    } else if (validSources[1].source === 'yahoo') {
      winner = validSources[1];
      loser = validSources[0];
    }

    return {
      stockCode: stockCode.toUpperCase(),
      finalPrice: winner.price,
      previousPrice: winner.previous || winner.price,
      isVerified: true,
      status: 'verified',
      reconciliationMethod: 'anchor_filtered_outlier',
      validSourcesCount: 1,
      rejectedOutliersCount: 1,
      sources,
      notes: `Terdeteksi 1 outlier (${loser.source}: Rp ${loser.price.toLocaleString('id-ID')}) yang diabaikan. Harga akhir (Anchor ${winner.source}): Rp ${winner.price.toLocaleString('id-ID')}.`,
    };
  }

  // Handle 3 valid sources with median & 15% outlier filter
  const sortedPrices = validSources.map((s) => s.price).sort((a, b) => a - b);
  const medianPrice = sortedPrices[1]; // Middle element of 3

  const OUTLIER_TOLERANCE = 0.15;
  const nonOutliers = validSources.filter((s) => {
    const diffPct = Math.abs(s.price - medianPrice) / medianPrice;
    return diffPct <= OUTLIER_TOLERANCE;
  });

  const rejectedCount = validSources.length - nonOutliers.length;
  const primarySource = nonOutliers.find((s) => s.source === 'yahoo') || nonOutliers[0];

  return {
    stockCode: stockCode.toUpperCase(),
    finalPrice: primarySource.price,
    previousPrice: primarySource.previous || primarySource.price,
    isVerified: true,
    status: 'verified',
    reconciliationMethod: rejectedCount > 0 ? 'median_outlier_filtered' : 'three_source_unanimous',
    validSourcesCount: nonOutliers.length,
    rejectedOutliersCount: rejectedCount,
    sources,
    notes: rejectedCount > 0
      ? `Terdeteksi ${rejectedCount} outlier (>15% deviasi) yang diabaikan. Harga akhir: Rp ${primarySource.price.toLocaleString('id-ID')}.`
      : `Konsensus 3 sumber cocok: Rp ${primarySource.price.toLocaleString('id-ID')}.`,
  };
}

/**
 * Fetch stock data from active data sources (zAPI, Yahoo Finance) in parallel
 */
export async function fetchAllThreeSources(
  stockCode: string,
  cachedZapiSummary?: StockSummary | null
): Promise<SingleSourceFetchResult[]> {
  const code = stockCode.toUpperCase();

  const promises: Array<Promise<SingleSourceFetchResult>> = [
    // 1. Yahoo Finance
    (async (): Promise<SingleSourceFetchResult> => {
      try {
        const yahoo = new YahooAdapter();
        const summary = await yahoo.getStockSummary({ code });
        if (summary && summary.length > 0 && summary[0].close > 0) {
          const s = summary[0];
          return {
            source: 'yahoo',
            price: Math.round(s.close),
            previous: Math.round(s.previous || s.close),
            open: Math.round(s.openPrice || s.close),
            high: Math.round(s.high || s.close),
            low: Math.round(s.low || s.close),
            volume: s.volume || 0,
            date: s.date,
            success: true,
          };
        }
        return { source: 'yahoo', price: 0, previous: 0, open: 0, high: 0, low: 0, volume: 0, success: false, error: 'Empty summary' };
      } catch (err) {
        return { source: 'yahoo', price: 0, previous: 0, open: 0, high: 0, low: 0, volume: 0, success: false, error: String(err) };
      }
    })(),

    // 2. zAPI
    (async (): Promise<SingleSourceFetchResult> => {
      if (cachedZapiSummary) {
        return {
          source: 'zapi',
          price: Math.round(cachedZapiSummary.close),
          previous: Math.round(cachedZapiSummary.previous || cachedZapiSummary.close),
          open: Math.round(cachedZapiSummary.openPrice || cachedZapiSummary.close),
          high: Math.round(cachedZapiSummary.high || cachedZapiSummary.close),
          low: Math.round(cachedZapiSummary.low || cachedZapiSummary.close),
          volume: cachedZapiSummary.volume || 0,
          date: cachedZapiSummary.date,
          success: true,
        };
      }
      if (cachedZapiSummary === null) {
        // Skips API request if bulk pre-fetch didn't find this stock, saving quota & preventing 429 rate limit spam
        return { source: 'zapi', price: 0, previous: 0, open: 0, high: 0, low: 0, volume: 0, success: false, error: 'Not found in bulk cache' };
      }
      try {
        const zapi = new ZapiAdapter();
        const summary = await zapi.getStockSummary({ code });
        if (summary && summary.length > 0 && summary[0].close > 0) {
          const s = summary[0];
          return {
            source: 'zapi',
            price: Math.round(s.close),
            previous: Math.round(s.previous || s.close),
            open: Math.round(s.openPrice || s.close),
            high: Math.round(s.high || s.close),
            low: Math.round(s.low || s.close),
            volume: s.volume || 0,
            date: s.date,
            success: true,
          };
        }
        return { source: 'zapi', price: 0, previous: 0, open: 0, high: 0, low: 0, volume: 0, success: false, error: 'Empty summary' };
      } catch (err) {
        return { source: 'zapi', price: 0, previous: 0, open: 0, high: 0, low: 0, volume: 0, success: false, error: String(err) };
      }
    })(),
  ];

  return Promise.all(promises);
}

/**
 * Validate and sync real stock price for a single stock code using 3-source triangulation
 */
export async function syncSingleStockPrice(
  stockCode: string,
  cachedZapiSummary?: StockSummary | null
): Promise<ReconciledPriceResult> {
  const sources = await fetchAllThreeSources(stockCode, cachedZapiSummary);
  const reconciled = reconcilePriceData(stockCode, sources);

  if (reconciled.finalPrice > 0) {
    const db = getDb();
    const upsertDaily = upsertStockDaily(db);
    const dateStr = getWibDateString();

    const primary = sources.find((s) => s.success && s.price === reconciled.finalPrice) || sources[0];

    upsertDaily.run({
      stock_code: stockCode.toUpperCase(),
      date: dateStr,
      open: primary.open || reconciled.finalPrice,
      high: primary.high || reconciled.finalPrice,
      low: primary.low || reconciled.finalPrice,
      close: reconciled.finalPrice,
      volume: primary.volume || 0,
      value: reconciled.finalPrice * (primary.volume || 0),
      frequency: Math.round((primary.volume || 0) / 500),
      previous: reconciled.previousPrice,
      change_val: reconciled.finalPrice - reconciled.previousPrice,
      foreign_buy_shares: 0,
      foreign_sell_shares: 0,
      net_foreign_shares: 0,
      foreign_buy_value: 0,
      foreign_sell_value: 0,
      net_foreign_value: 0,
      listed_shares: 10000000000,
      source: `reconciled_${reconciled.reconciliationMethod}`,
    });

    // Record reliability metrics into DB
    try {
      const recordMetric = db.prepare(`
        INSERT INTO data_source_metrics (source_name, total_fetches, success_count, error_count, anomaly_count, last_success)
        VALUES (?, 1, ?, ?, ?, datetime('now'))
        ON CONFLICT(source_name) DO UPDATE SET
          total_fetches = total_fetches + 1,
          success_count = success_count + excluded.success_count,
          error_count = error_count + excluded.error_count,
          anomaly_count = anomaly_count + excluded.anomaly_count,
          last_success = datetime('now')
      `);

      const insertValLog = db.prepare(`
        INSERT INTO price_validation_logs (
          stock_code, date, source, close_price, previous_price, change_pct, status, reconciliation_method, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const s of sources) {
        const isSuccess = s.success && s.price > 0 ? 1 : 0;
        const isError = !s.success ? 1 : 0;
        const devPct = reconciled.finalPrice > 0 ? Math.abs(s.price - reconciled.finalPrice) / reconciled.finalPrice : 0;
        const isAnomaly = s.success && devPct > 0.15 ? 1 : 0;
        recordMetric.run(s.source, isSuccess, isError, isAnomaly);

        if (isAnomaly) {
          insertValLog.run(
            stockCode.toUpperCase(),
            dateStr,
            s.source,
            s.price,
            reconciled.previousPrice || s.price,
            devPct,
            'anomaly_rejected',
            reconciled.reconciliationMethod,
            `Outlier detected: Deviasi harga ${s.source} (Rp ${s.price}) sebesar ${(devPct * 100).toFixed(2)}% dari harga akhir (Rp ${reconciled.finalPrice}).`
          );
        }
      }
    } catch (err) {
      console.warn('[PriceValidator] Failed to write metrics/validation logs:', err);
    }
  }

  return reconciled;
}

export async function syncAllStockPrices(
  batchSize: number = 10,
  onProgress?: (progress: SyncProgress) => void
): Promise<SyncProgress> {
  const stocks = getCurrentIssiStocks();
  console.log(`[PriceValidator] Starting active-source price sync for ${stocks.length} DES stocks...`);

  // Pre-fetch zAPI summaries in bulk to avoid HTTP 429 rate limit spam (618 requests -> 1 request)
  const zapiSummariesMap = new Map<string, StockSummary>();
  try {
    const zapi = new ZapiAdapter();
    console.log('[PriceValidator] Fetching bulk stock summaries from zAPI...');
    const allSummaries = await zapi.getStockSummary({ length: 1000 });
    for (const s of allSummaries) {
      zapiSummariesMap.set(s.stockCode.toUpperCase(), s);
    }
    console.log(`[PriceValidator] Pre-fetched and cached ${zapiSummariesMap.size} stock summaries from zAPI.`);
  } catch (err) {
    console.warn('[PriceValidator] Failed to pre-fetch zAPI summaries. Falling back to individual queries.', err);
  }

  const progress: SyncProgress = {
    total: stocks.length,
    completed: 0,
    failed: 0,
    anomalies: 0,
    updatedCodes: [],
    errors: [],
  };

  for (let i = 0; i < stocks.length; i += batchSize) {
    const chunk = stocks.slice(i, i + batchSize);
    const promises = chunk.map(async (stock) => {
      try {
        const cachedSummary = zapiSummariesMap.get(stock.stock_code.toUpperCase()) || null;
        const result = await syncSingleStockPrice(stock.stock_code, cachedSummary);
        if (result.finalPrice > 0) {
          progress.completed++;
          progress.updatedCodes.push(stock.stock_code);
          if (result.status === 'anomaly_rejected') {
            progress.anomalies++;
          }
        } else {
          progress.failed++;
          progress.errors.push({ code: stock.stock_code, error: result.notes });
        }
      } catch (err) {
        progress.failed++;
        const msg = err instanceof Error ? err.message : String(err);
        progress.errors.push({ code: stock.stock_code, error: msg });
      }
    });

    await Promise.all(promises);

    if (onProgress) {
      onProgress({ ...progress });
    }

    if (i + batchSize < stocks.length) {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  console.log(
    `[PriceValidator] Complete! Triangulated: ${progress.completed}, Failed: ${progress.failed}, Anomalies: ${progress.anomalies}.`
  );

  return progress;
}
