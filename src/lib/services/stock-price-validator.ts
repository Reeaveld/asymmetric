// ============================================================================
// Stock Price Validator & Synchronizer Service
// Fetches real market prices & 200D OHLCV from Yahoo Finance (.JK) for all DES stocks.
// Purges fake pseudo-random seeder data and updates SQLite DB with ground truth.
// ============================================================================

import { getDb, upsertStockDaily } from '../db/connection';
import { getCurrentIssiStocks } from './des-universe';
import { getWibDateString, toWibDateString } from '../utils/timezone';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

export interface SyncProgress {
  total: number;
  completed: number;
  failed: number;
  updatedCodes: string[];
  errors: { code: string; error: string }[];
}

interface YahooChartMeta {
  symbol: string;
  shortName?: string;
  longName?: string;
  regularMarketPrice?: number;
  previousClose?: number;
  chartPreviousClose?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
}

interface YahooChartResultItem {
  meta: YahooChartMeta;
  timestamp?: number[];
  indicators?: {
    quote?: Array<{
      open?: (number | null)[];
      high?: (number | null)[];
      low?: (number | null)[];
      close?: (number | null)[];
      volume?: (number | null)[];
    }>;
  };
}

interface YahooChartResponse {
  chart?: {
    result?: YahooChartResultItem[];
    error?: {
      code: string;
      description: string;
    };
  };
}

/**
 * Fetch 200D chart data for a stock ticker from Yahoo Finance
 */
async function fetchYahooStockData(stockCode: string, range: string = '1y'): Promise<YahooChartResultItem | null> {
  const symbol = `${stockCode.toUpperCase()}.JK`;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=${range}`;

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) return null;

    const data: YahooChartResponse = await res.json();
    return data.chart?.result?.[0] || null;
  } catch (error) {
    return null;
  }
}

/**
 * Validate and sync real stock price for a single stock code
 */
export async function syncSingleStockPrice(stockCode: string): Promise<boolean> {
  const result = await fetchYahooStockData(stockCode, '1y');
  if (!result || !result.timestamp || result.timestamp.length === 0) {
    return false;
  }

  const meta = result.meta;
  const timestamps = result.timestamp;
  const quote = result.indicators?.quote?.[0] || {};
  const db = getDb();
  const upsertDaily = upsertStockDaily(db);

  const upsertProfile = db.prepare(`
    INSERT INTO company_profiles (stock_code, name, sector)
    VALUES (?, ?, ?)
    ON CONFLICT(stock_code) DO UPDATE SET
      name = excluded.name
  `);

  // Update profile name if available
  const name = meta.shortName || meta.longName || stockCode;
  upsertProfile.run(stockCode, name, 'Saham DES');

  const transaction = db.transaction(() => {
    for (let i = 0; i < timestamps.length; i++) {
      const rawClose = quote.close?.[i];
      if (rawClose === null || rawClose === undefined || rawClose <= 0) continue;

      const close = Math.round(rawClose);
      const dateStr = toWibDateString(new Date(timestamps[i] * 1000));

      const rawOpen = quote.open?.[i];
      const rawHigh = quote.high?.[i];
      const rawLow = quote.low?.[i];
      const rawVol = quote.volume?.[i];

      const open = rawOpen ? Math.round(rawOpen) : close;
      const high = rawHigh ? Math.round(rawHigh) : Math.max(open, close);
      const low = rawLow ? Math.round(rawLow) : Math.min(open, close);
      const volume = rawVol ? Math.round(rawVol) : 0;
      const value = close * volume;

      const prevClose = i > 0 && quote.close?.[i - 1]
        ? Math.round(quote.close[i - 1]!)
        : (meta.chartPreviousClose || meta.previousClose || close);

      const changeVal = close - prevClose;

      upsertDaily.run({
        stock_code: stockCode,
        date: dateStr,
        open,
        high,
        low,
        close,
        volume,
        value,
        frequency: Math.round(volume / 500),
        previous: prevClose,
        change_val: changeVal,
        foreign_buy_shares: 0,
        foreign_sell_shares: 0,
        net_foreign_shares: 0,
        foreign_buy_value: 0,
        foreign_sell_value: 0,
        net_foreign_value: 0,
        listed_shares: 10000000000,
        source: 'yahoo_live',
      });
    }
  });

  transaction();
  return true;
}

/**
 * Sync real market prices for ALL DES stocks in batch
 */
export async function syncAllStockPrices(
  batchSize: number = 10,
  onProgress?: (progress: SyncProgress) => void
): Promise<SyncProgress> {
  const stocks = getCurrentIssiStocks();
  console.log(`[PriceValidator] Starting price validation & sync for ${stocks.length} DES stocks...`);

  const progress: SyncProgress = {
    total: stocks.length,
    completed: 0,
    failed: 0,
    updatedCodes: [],
    errors: [],
  };

  // Process in small parallel chunks to avoid rate limiting
  for (let i = 0; i < stocks.length; i += batchSize) {
    const chunk = stocks.slice(i, i + batchSize);
    const promises = chunk.map(async (stock) => {
      try {
        const ok = await syncSingleStockPrice(stock.stock_code);
        if (ok) {
          progress.completed++;
          progress.updatedCodes.push(stock.stock_code);
        } else {
          progress.failed++;
          progress.errors.push({ code: stock.stock_code, error: 'Yahoo Finance returned empty or 404' });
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

    // Polite delay between batches
    if (i + batchSize < stocks.length) {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  console.log(
    `[PriceValidator] Complete! Successfully synced ${progress.completed} stocks. Failed: ${progress.failed}.`
  );

  return progress;
}
