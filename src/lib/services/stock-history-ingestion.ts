// ============================================================================
// Stock History Ingestion Service
// Downloads and stores OHLCV + foreign flow data for ISSI constituents
// Uses Zapi stock-history endpoint (data available back to ~2020)
// ============================================================================

import { getAdapterManager } from '../data-sources/adapter-manager';
import { YahooAdapter } from '../data-sources/yahoo-adapter';
import { getDb, upsertStockDaily, getLatestStockDate } from '../db/connection';
import { getCurrentIssiStocks } from './des-universe';
import { getWibDateString, toWibDateString } from '../utils/timezone';
import type { StockSummary, ForeignFlow } from '../data-sources/types';

interface IngestionProgress {
  total: number;
  completed: number;
  failed: number;
  skipped: number;
  errors: { code: string; error: string }[];
}

/**
 * Ingest live fundamental financial data for a stock from Yahoo/API
 */
export async function ingestStockFinancials(code: string): Promise<boolean> {
  try {
    const yahoo = new YahooAdapter();
    const finData = await yahoo.getFinancialData(code);
    if (!finData) return false;

    const db = getDb();
    db.prepare(`
      INSERT INTO financial_data (
        stock_code, year, period, total_assets, total_liabilities, total_equity,
        interest_bearing_debt, revenue, cost_of_revenue, gross_profit,
        operating_income, net_income, non_halal_income, earnings_per_share,
        book_value_per_share, shares_outstanding, operating_cash_flow, free_cash_flow,
        ebitda, current_ratio, dividend_yield, payout_ratio, source_file, parse_confidence
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(stock_code, year, period) DO UPDATE SET
        total_assets = excluded.total_assets,
        total_liabilities = excluded.total_liabilities,
        total_equity = excluded.total_equity,
        interest_bearing_debt = excluded.interest_bearing_debt,
        revenue = excluded.revenue,
        cost_of_revenue = excluded.cost_of_revenue,
        gross_profit = excluded.gross_profit,
        operating_income = excluded.operating_income,
        net_income = excluded.net_income,
        earnings_per_share = excluded.earnings_per_share,
        book_value_per_share = excluded.book_value_per_share,
        shares_outstanding = excluded.shares_outstanding,
        operating_cash_flow = excluded.operating_cash_flow,
        free_cash_flow = excluded.free_cash_flow,
        ebitda = excluded.ebitda,
        current_ratio = excluded.current_ratio,
        dividend_yield = excluded.dividend_yield,
        payout_ratio = excluded.payout_ratio,
        source_file = excluded.source_file,
        parse_confidence = excluded.parse_confidence
    `).run(
      finData.code,
      finData.year,
      finData.period,
      finData.totalAssets,
      finData.totalLiabilities,
      finData.totalEquity,
      finData.interestBearingDebt,
      finData.revenue,
      finData.costOfRevenue,
      finData.grossProfit,
      finData.operatingIncome,
      finData.netIncome,
      finData.nonHalalIncome,
      finData.earningsPerShare,
      finData.bookValuePerShare,
      finData.sharesOutstanding,
      finData.operatingCashFlow || null,
      finData.freeCashFlow || null,
      finData.ebitda || null,
      finData.currentRatio || null,
      finData.dividendYield || null,
      finData.payoutRatio || null,
      finData.sourceFile,
      finData.parseConfidence
    );

    // Also update company_profiles with dividend info if dividend_yield is found
    if (finData.dividendYield !== null && finData.dividendYield !== undefined) {
      try {
        const divYieldPct = finData.dividendYield;
        const currentPriceRow = db.prepare(`SELECT close FROM stock_daily WHERE stock_code = ? ORDER BY date DESC LIMIT 1`).get(code) as { close: number } | undefined;
        const price = currentPriceRow?.close || 1000; // fallback price
        const annualDividend = Math.round(price * divYieldPct);
        
        if (annualDividend > 0) {
          const divJson = JSON.stringify([{
            cashPerShare: annualDividend,
            exDate: new Date().toISOString().slice(0, 10), // mock ex-date as today for yield calculations
            bookYear: String(new Date().getFullYear() - 1)
          }]);
          
          db.prepare(`
            INSERT INTO company_profiles (stock_code, name, dividends_json)
            VALUES (?, ?, ?)
            ON CONFLICT(stock_code) DO UPDATE SET
              dividends_json = excluded.dividends_json
          `).run(code.toUpperCase(), code.toUpperCase(), divJson);
        }
      } catch (err) {
        console.warn(`[Ingestion] Failed to update dividend profile for ${code}:`, err);
      }
    }

    return true;
  } catch (err) {
    console.warn(`[Ingestion] Failed to ingest financials for ${code}:`, err);
    return false;
  }
}

/**
 * Ingest live stock-specific broker summary for a stock from Index Alpha or fallback
 */
export async function ingestStockBrokerSummary(code: string, date?: string): Promise<boolean> {
  const db = getDb();
  const adapterManager = getAdapterManager();
  const targetDate = date || getWibDateString();

  try {
    const brokerSummaries = await adapterManager.getBrokerSummary({
      code,
      date: targetDate,
    });

    if (!brokerSummaries || brokerSummaries.length === 0) {
      return false;
    }

    const upsert = db.prepare(`
      INSERT INTO stock_broker_summary (
        stock_code, date, broker_code, buy_volume, buy_value, buy_frequency,
        sell_volume, sell_value, sell_frequency, net_volume, net_value, source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(stock_code, date, broker_code) DO UPDATE SET
        buy_volume = excluded.buy_volume,
        buy_value = excluded.buy_value,
        buy_frequency = excluded.buy_frequency,
        sell_volume = excluded.sell_volume,
        sell_value = excluded.sell_value,
        sell_frequency = excluded.sell_frequency,
        net_volume = excluded.net_volume,
        net_value = excluded.net_value,
        source = excluded.source,
        fetched_at = datetime('now')
    `);

    const transaction = db.transaction(() => {
      for (const item of brokerSummaries) {
        upsert.run(
          code.toUpperCase(),
          targetDate,
          item.brokerCode,
          item.buyVolume || 0,
          item.buyValue || 0,
          item.buyFrequency || 0,
          item.sellVolume || 0,
          item.sellValue || 0,
          item.sellFrequency || 0,
          item.netVolume || 0,
          item.netValue || 0,
          'index_alpha'
        );
      }
    });

    transaction();
    return true;
  } catch (err) {
    console.warn(`[Ingestion] Failed to ingest broker summary for ${code}:`, err);
    return false;
  }
}

/**
 * Ingest historical stock data for all active ISSI constituents.
 * Uses incremental sync — only fetches data newer than what's already in DB.
 *
 * @param maxDays Maximum trading days to fetch per stock (default: 2000 ≈ 8 years)
 * @param batchDelay Delay between stocks in ms (to respect rate limits)
 * @param onProgress Callback for progress updates
 */
export async function ingestAllIssiHistory(
  maxDays: number = 2000,
  batchDelay: number = 1500,
  onProgress?: (progress: IngestionProgress) => void
): Promise<IngestionProgress> {
  const stocks = getCurrentIssiStocks();

  if (stocks.length === 0) {
    console.warn('[Ingestion] No active ISSI stocks found. Run ISSI universe refresh first.');
    return { total: 0, completed: 0, failed: 0, skipped: 0, errors: [] };
  }

  console.log(`[Ingestion] Starting history ingestion for ${stocks.length} ISSI stocks...`);

  const progress: IngestionProgress = {
    total: stocks.length,
    completed: 0,
    failed: 0,
    skipped: 0,
    errors: [],
  };

  for (let i = 0; i < stocks.length; i++) {
    const stock = stocks[i];

    try {
      const result = await ingestStockHistory(stock.stock_code, maxDays);

      if (result.recordsInserted > 0) {
        progress.completed++;
        console.log(
          `[Ingestion] [${i + 1}/${stocks.length}] ${stock.stock_code}: ${result.recordsInserted} records ` +
          `(${result.fromDate} to ${result.toDate})`
        );
      } else {
        progress.skipped++;
        console.log(`[Ingestion] [${i + 1}/${stocks.length}] ${stock.stock_code}: already up to date`);
      }
    } catch (error) {
      progress.failed++;
      const errMsg = error instanceof Error ? error.message : String(error);
      progress.errors.push({ code: stock.stock_code, error: errMsg });
      console.error(`[Ingestion] [${i + 1}/${stocks.length}] ${stock.stock_code}: FAILED - ${errMsg}`);
    }

    // Report progress
    if (onProgress) {
      onProgress({ ...progress });
    }

    // Rate limit delay between stocks
    if (i < stocks.length - 1) {
      await new Promise(resolve => setTimeout(resolve, batchDelay));
    }
  }

  console.log(
    `[Ingestion] Complete. Success: ${progress.completed}, Skipped: ${progress.skipped}, ` +
    `Failed: ${progress.failed} of ${progress.total}`
  );

  return progress;
}

/**
 * Ingest historical data for a single stock.
 * Performs incremental sync — only fetches data newer than what's in DB.
 */
export async function ingestStockHistory(
  code: string,
  maxDays: number = 2000
): Promise<{
  recordsInserted: number;
  fromDate: string;
  toDate: string;
}> {
  const db = getDb();
  const adapterManager = getAdapterManager();
  const upsert = upsertStockDaily(db);

  // Check what data we already have
  const latestDate = getLatestStockDate(db, code);

  // Count real historical data rows (excluding seeder)
  const realCountRow = db.prepare(`
    SELECT COUNT(*) as cnt FROM stock_daily WHERE stock_code = ? AND source != 'seeder'
  `).get(code) as { cnt: number };
  const hasRealHistory = realCountRow.cnt >= 100;

  // Build fetch parameters
  const today = getWibDateString();
  let fetchFrom: string | undefined;

  if (latestDate && hasRealHistory) {
    // Incremental: start from day after latest
    const nextDay = new Date(latestDate);
    nextDay.setDate(nextDay.getDate() + 1);
    fetchFrom = toWibDateString(nextDay);

    // If latest date is today or later, skip history sync but check financials and broker summary
    if (fetchFrom > today) {
      const hasFin = db.prepare('SELECT COUNT(*) as c FROM financial_data WHERE stock_code = ?').get(code) as { c: number };
      if (hasFin.c === 0) {
        await ingestStockFinancials(code).catch(() => {});
      }
      // Check if we have broker summary for today
      const hasBS = db.prepare('SELECT COUNT(*) as c FROM stock_broker_summary WHERE stock_code = ? AND date = ?').get(code, today) as { c: number };
      if (hasBS.c === 0) {
        await ingestStockBrokerSummary(code).catch(() => {});
      }
      return { recordsInserted: 0, fromDate: '', toDate: '' };
    }
  }

  // Fetch from API
  const history = await adapterManager.getStockHistory(code, {
    from: fetchFrom,
    to: today,
    length: fetchFrom ? undefined : maxDays,
  });

  if (!history.items || history.items.length === 0) {
    return { recordsInserted: 0, fromDate: '', toDate: '' };
  }

  // Insert into database using transaction for performance
  const transaction = db.transaction(() => {
    for (const item of history.items) {
      upsert.run({
        stock_code: code,
        date: item.date,
        open: item.open,
        high: item.high,
        low: item.low,
        close: item.close,
        volume: item.volume,
        value: item.value,
        frequency: item.frequency,
        previous: item.previous,
        change_val: item.change,
        foreign_buy_shares: item.foreignBuyShares || 0,
        foreign_sell_shares: item.foreignSellShares || 0,
        net_foreign_shares: item.netForeignShares || 0,
        foreign_buy_value: item.foreignBuyValue || 0,
        foreign_sell_value: item.foreignSellValue || 0,
        net_foreign_value: item.netForeignValue || 0,
        listed_shares: item.listedShares || 0,
        source: 'api',
      });
    }
  });

  transaction();

  // Determine date range
  const dates = history.items.map(i => i.date).sort();
  const fromDate = dates[0] || '';
  const toDate = dates[dates.length - 1] || '';

  // Ingest real financials from Yahoo
  try {
    await ingestStockFinancials(code);
  } catch (err) {
    console.warn(`[Ingestion] Failed to ingest financials for ${code} during history sync:`, err);
  }

  // Ingest broker summary from Index Alpha
  try {
    await ingestStockBrokerSummary(code);
  } catch (err) {
    console.warn(`[Ingestion] Failed to ingest broker summary for ${code} during history sync:`, err);
  }

  return {
    recordsInserted: history.items.length,
    fromDate,
    toDate,
  };
}

/**
 * Ingest today's stock summary for all stocks (lighter than full history).
 * Useful for daily refresh.
 */
export async function ingestDailySummary(date?: string): Promise<{
  recordsInserted: number;
}> {
  const adapterManager = getAdapterManager();
  const db = getDb();
  const upsert = upsertStockDaily(db);

  // Fetch all stock summaries for the date
  const allSummaries: StockSummary[] = [];
  let start = 0;
  const batchSize = 1000;

  while (true) {
    const batch = await adapterManager.getStockSummary({
      date,
      length: batchSize,
      start,
    });

    allSummaries.push(...batch);

    if (batch.length < batchSize) break;
    start += batchSize;

    // Small delay between pagination requests
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  if (allSummaries.length === 0) {
    return { recordsInserted: 0 };
  }

  // Insert using transaction
  const transaction = db.transaction(() => {
    for (const item of allSummaries) {
      const dateStr = item.date ? toWibDateString(item.date) : date || getWibDateString();

      upsert.run({
        stock_code: item.stockCode,
        date: dateStr,
        open: item.openPrice,
        high: item.high,
        low: item.low,
        close: item.close,
        volume: item.volume,
        value: item.value,
        frequency: item.frequency,
        previous: item.previous,
        change_val: item.change,
        foreign_buy_shares: item.foreignBuy || 0,
        foreign_sell_shares: item.foreignSell || 0,
        net_foreign_shares: (item.foreignBuy || 0) - (item.foreignSell || 0),
        foreign_buy_value: 0, // Not available from stock-summary
        foreign_sell_value: 0,
        net_foreign_value: 0,
        listed_shares: item.listedShares || 0,
        source: 'zapi',
      });
    }
  });

  transaction();

  console.log(`[Ingestion] Daily summary: ${allSummaries.length} stocks ingested for ${date || 'latest'}`);

  return { recordsInserted: allSummaries.length };
}

/**
 * Ingest foreign flow data for a specific date
 */
export async function ingestForeignFlow(date?: string): Promise<{
  recordsInserted: number;
}> {
  const adapterManager = getAdapterManager();
  const db = getDb();

  const upsert = db.prepare(`
    INSERT INTO foreign_flow_daily (
      stock_code, date, close, volume, value,
      foreign_buy_shares, foreign_sell_shares, net_foreign_shares, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'zapi')
    ON CONFLICT(stock_code, date) DO UPDATE SET
      close = excluded.close,
      volume = excluded.volume,
      value = excluded.value,
      foreign_buy_shares = excluded.foreign_buy_shares,
      foreign_sell_shares = excluded.foreign_sell_shares,
      net_foreign_shares = excluded.net_foreign_shares,
      fetched_at = datetime('now')
  `);

  // Fetch all foreign flow data
  const allFlows: ForeignFlow[] = [];
  const batchSize = 200;

  while (true) {
    const batch = await adapterManager.getForeignFlow({
      date,
      sort: 'net',
      length: batchSize,
    });

    allFlows.push(...batch);

    if (batch.length < batchSize) break;
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  if (allFlows.length === 0) {
    return { recordsInserted: 0 };
  }

  const transaction = db.transaction(() => {
    for (const item of allFlows) {
      const dateStr = item.date ? toWibDateString(item.date) : date || getWibDateString();

      upsert.run(
        item.code,
        dateStr,
        item.close,
        item.volume,
        item.value,
        item.foreignBuyShares,
        item.foreignSellShares,
        item.netForeignShares
      );
    }
  });

  transaction();

  console.log(`[Ingestion] Foreign flow: ${allFlows.length} records ingested for ${date || 'latest'}`);

  return { recordsInserted: allFlows.length };
}

/**
 * Get ingestion stats from database
 */
export function getIngestionStats(): {
  totalStocks: number;
  totalRecords: number;
  dateRange: { earliest: string; latest: string } | null;
  lastSync: string | null;
} {
  const db = getDb();

  const stockCount = db.prepare(
    'SELECT COUNT(DISTINCT stock_code) as cnt FROM stock_daily'
  ).get() as { cnt: number };

  const recordCount = db.prepare(
    'SELECT COUNT(*) as cnt FROM stock_daily'
  ).get() as { cnt: number };

  const dateRange = db.prepare(
    'SELECT MIN(date) as earliest, MAX(date) as latest FROM stock_daily'
  ).get() as { earliest: string | null; latest: string | null };

  const lastSync = db.prepare(
    "SELECT value FROM app_config WHERE key = 'last_full_sync'"
  ).get() as { value: string } | undefined;

  return {
    totalStocks: stockCount.cnt,
    totalRecords: recordCount.cnt,
    dateRange: dateRange.earliest ? {
      earliest: dateRange.earliest,
      latest: dateRange.latest || '',
    } : null,
    lastSync: lastSync?.value || null,
  };
}
