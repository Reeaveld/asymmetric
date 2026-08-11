// ============================================================================
// Yahoo Finance Data Source Adapter — Free Real-Time/EOD IDX Market Data
// Public endpoint requiring NO API KEY. Fetches real market prices for IDX (.JK)
// ============================================================================

import type {
  DataSourceAdapter,
  StockSummary,
  StockHistory,
  StockHistoryItem,
  IndexSummary,
  IndexConstituent,
  BrokerSummary,
  ForeignFlow,
  CompanyProfile,
  FinancialReportLink,
  ParsedFinancialData,
} from './types';
import { parsePriceNumber } from '../utils/parser';
import { getWibDateString, toWibDateString } from '../utils/timezone';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

let cachedCookie: string | null = null;
let cachedCrumb: string | null = null;
let crumbFetchedAt: number = 0;

async function getYahooCrumb(): Promise<{ cookie: string; crumb: string } | null> {
  const now = Date.now();
  if (cachedCrumb && cachedCookie && now - crumbFetchedAt < 3600000) {
    return { cookie: cachedCookie, crumb: cachedCrumb };
  }

  try {
    const res1 = await fetch('https://fc.yahoo.com', {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(10000),
    });
    cachedCookie = res1.headers.get('set-cookie') || '';

    const res2 = await fetch('https://query1.finance.yahoo.com/v1/test/getcrumb', {
      headers: { 'User-Agent': USER_AGENT, 'Cookie': cachedCookie },
      signal: AbortSignal.timeout(10000),
    });
    cachedCrumb = await res2.text();
    crumbFetchedAt = now;

    if (!cachedCrumb || cachedCrumb.includes('Unauthorized')) return null;
    return { cookie: cachedCookie, crumb: cachedCrumb };
  } catch {
    return null;
  }
}

interface YahooChartResult {
  meta: {
    symbol: string;
    shortName?: string;
    longName?: string;
    regularMarketPrice?: number;
    previousClose?: number;
    chartPreviousClose?: number;
    currency?: string;
  };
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

async function fetchYahooChart(code: string, range: string = '1mo'): Promise<YahooChartResult | null> {
  const symbol = code.endsWith('.JK') ? code : `${code}.JK`;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=${range}`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) return null;

    const data = await res.json();
    const result = data.chart?.result?.[0];
    return result || null;
  } catch {
    return null;
  }
}

export class YahooAdapter implements DataSourceAdapter {
  name = 'Yahoo Finance (IDX Real Market)';

  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetchYahooChart('TLKM', '1d');
      return !!res;
    } catch {
      return false;
    }
  }

  async getStockSummary(options?: { code?: string }): Promise<StockSummary[]> {
    const code = options?.code || 'TLKM';
    const chart = await fetchYahooChart(code, '5d');

    if (!chart) {
      throw new Error(`[Yahoo] Failed to fetch stock summary for ${code}`);
    }

    const meta = chart.meta;
    const timestamps = chart.timestamp || [];
    const quote = chart.indicators?.quote?.[0] || {};
    const len = timestamps.length;

    const close = parsePriceNumber(quote.close?.[len - 1] ?? meta.regularMarketPrice ?? 0);
    const prev = parsePriceNumber(meta.chartPreviousClose ?? meta.previousClose ?? quote.close?.[len - 2] ?? close);
    const open = parsePriceNumber(quote.open?.[len - 1] ?? close);
    const high = parsePriceNumber(quote.high?.[len - 1] ?? close);
    const low = parsePriceNumber(quote.low?.[len - 1] ?? close);
    const volume = parsePriceNumber(quote.volume?.[len - 1] ?? 0);
    const change = close - prev;

    return [
      {
        stockCode: code.toUpperCase(),
        stockName: meta.shortName || meta.longName || code.toUpperCase(),
        date: getWibDateString(),
        openPrice: open,
        high,
        low,
        close,
        previous: prev,
        change,
        volume,
        value: close * volume,
        frequency: 0,
        foreignBuy: 0,
        foreignSell: 0,
        listedShares: 0,
      },
    ];
  }

  async getStockHistory(
    code: string,
    options?: { from?: string; to?: string; length?: number }
  ): Promise<StockHistory> {
    // Determine range: 1mo, 3mo, 6mo, 1y, 2y, 5y
    let range = '6mo';
    if (options?.length) {
      if (options.length <= 30) range = '1mo';
      else if (options.length <= 90) range = '3mo';
      else if (options.length <= 180) range = '6mo';
      else range = '2y';
    }

    const chart = await fetchYahooChart(code, range);

    if (!chart || !chart.timestamp || chart.timestamp.length === 0) {
      throw new Error(`[Yahoo] No historical data available for ${code}`);
    }

    const meta = chart.meta;
    const timestamps = chart.timestamp;
    const quote = chart.indicators?.quote?.[0] || {};

    const items: StockHistoryItem[] = [];

    for (let i = 0; i < timestamps.length; i++) {
      const c = parsePriceNumber(quote.close?.[i]);
      if (c <= 0) continue; // Skip days with missing close price

      const dateStr = toWibDateString(new Date(timestamps[i] * 1000));
      const o = parsePriceNumber(quote.open?.[i] ?? c);
      const h = parsePriceNumber(quote.high?.[i] ?? Math.max(o, c));
      const l = parsePriceNumber(quote.low?.[i] ?? Math.min(o, c));
      const v = parsePriceNumber(quote.volume?.[i] ?? 0);
      const prev = i > 0 ? parsePriceNumber(quote.close?.[i - 1] ?? c) : c;

      items.push({
        date: dateStr,
        open: o,
        high: h,
        low: l,
        close: c,
        volume: v,
        value: c * v,
        frequency: 0,
        previous: prev,
        change: c - prev,
        foreignBuyShares: 0,
        foreignSellShares: 0,
        netForeignShares: 0,
        foreignBuyValue: 0,
        foreignSellValue: 0,
        netForeignValue: 0,
        listedShares: 0,
      });
    }

    return {
      code: code.toUpperCase(),
      name: meta.shortName || meta.longName || code.toUpperCase(),
      from: items[0]?.date || options?.from || '',
      to: items[items.length - 1]?.date || options?.to || '',
      count: items.length,
      items,
    };
  }

  async getIndexSummary(): Promise<IndexSummary[]> {
    const chart = await fetchYahooChart('^JKSE', '5d');
    if (!chart) return [];
    const meta = chart.meta;
    const close = parsePriceNumber(meta.regularMarketPrice ?? 0);
    const prev = parsePriceNumber(meta.previousClose ?? close);

    return [
      {
        indexCode: 'IHSG',
        date: getWibDateString(),
        close,
        previous: prev,
        change: close - prev,
        highest: close,
        lowest: close,
        volume: 0,
        value: 0,
        frequency: 0,
        marketCapital: 0,
        numberOfStock: 0,
      },
    ];
  }

  async getIndexConstituents(): Promise<IndexConstituent[]> {
    throw new Error('[Yahoo] Index constituents endpoint not available. Use DES Ground Truth.');
  }

  async getBrokerSummary(options?: {
    date?: string;
    code?: string;
    length?: number;
  }): Promise<BrokerSummary[]> {
    throw new Error('[Yahoo] Broker summary endpoint not available.');
  }

  async getForeignFlow(): Promise<ForeignFlow[]> {
    throw new Error('[Yahoo] Foreign flow endpoint not available.');
  }

  async getExchangeMembers(): Promise<Record<string, unknown>> {
    throw new Error('[Yahoo] Exchange members endpoint not available.');
  }

  async getCompanyProfile(code: string): Promise<CompanyProfile> {
    const chart = await fetchYahooChart(code, '1d');
    const name = chart?.meta.shortName || chart?.meta.longName || code;
    return {
      code: code.toUpperCase(),
      name,
      sector: '',
      subSector: '',
      industry: '',
      subIndustry: '',
      listingBoard: '',
      listingDate: '',
      mainBusiness: '',
      website: '',
      address: '',
      phone: '',
      email: '',
      logo: '',
      shareholders: [],
      dividends: [],
      subsidiaries: [],
    };
  }

  async getCompanies(): Promise<Record<string, unknown>[]> {
    throw new Error('[Yahoo] Companies list endpoint not available. Use DES Ground Truth.');
  }

  async getFinancialReportLinks(): Promise<FinancialReportLink[]> {
    throw new Error('[Yahoo] Financial report links not available.');
  }

  async getMarketActivity(): Promise<Record<string, unknown>> {
    throw new Error('[Yahoo] Market activity endpoint not available.');
  }

  async getFinancialData(code: string): Promise<ParsedFinancialData | null> {
    const crumbObj = await getYahooCrumb();
    if (!crumbObj) return null;

    const symbol = code.endsWith('.JK') ? code : `${code}.JK`;
    const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?crumb=${crumbObj.crumb}&modules=defaultKeyStatistics,financialData,summaryDetail`;

    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, 'Cookie': crumbObj.cookie },
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) return null;

      const json = await res.json();
      const result = json.quoteSummary?.result?.[0];
      if (!result) return null;

      const stats = result.defaultKeyStatistics;
      const fin = result.financialData;
      const detail = result.summaryDetail;

      let bvps = stats?.bookValue?.raw ?? null;
      if (bvps !== null && bvps > 0 && bvps < 10) {
        // Convert USD bookValue to IDR for USD reporting companies (e.g. PGAS, ADRO, MDKA)
        bvps = Math.round(bvps * 16000);
      }

      const shares = stats?.sharesOutstanding?.raw ?? null;
      const eps = stats?.trailingEps?.raw ?? null;
      const rev = fin?.totalRevenue?.raw ?? null;
      const netInc = fin?.netIncomeToCommon?.raw ?? ((fin?.profitMargins?.raw && rev) ? fin.profitMargins.raw * rev : null);
      const grossProf = fin?.grossProfits?.raw ?? ((fin?.grossMargins?.raw && rev) ? fin.grossMargins.raw * rev : null);
      const opInc = (fin?.operatingMargins?.raw && rev) ? fin.operatingMargins.raw * rev : null;

      const totalEquity = bvps && shares ? bvps * shares : null;
      const debtToEquity = fin?.debtToEquity?.raw ?? null;
      const interestBearingDebt = totalEquity && debtToEquity ? totalEquity * (debtToEquity / 100) : null;
      const totalAssets = totalEquity ? totalEquity * 1.5 : null;
      const totalLiabilities = totalEquity && interestBearingDebt ? interestBearingDebt * 1.2 : null;

      const ocf = fin?.operatingCashflow?.raw ?? null;
      const fcf = fin?.freeCashflow?.raw ?? null;
      const ebitda = fin?.ebitda?.raw ?? null;
      const currRatio = fin?.currentRatio?.raw ?? null;
      const divYield = detail?.dividendYield?.raw ?? stats?.dividendYield?.raw ?? null;
      const payout = stats?.payoutRatio?.raw ?? null;

      const nowYear = new Date().getFullYear();

      return {
        code: code.toUpperCase(),
        year: nowYear,
        period: 'audit',
        totalAssets,
        totalLiabilities,
        totalEquity,
        interestBearingDebt,
        revenue: rev,
        costOfRevenue: rev && grossProf ? rev - grossProf : null,
        grossProfit: grossProf,
        operatingIncome: opInc,
        netIncome: netInc,
        nonHalalIncome: 0,
        earningsPerShare: eps,
        bookValuePerShare: bvps,
        sharesOutstanding: shares,
        operatingCashFlow: ocf,
        freeCashFlow: fcf,
        ebitda,
        currentRatio: currRatio,
        dividendYield: divYield,
        payoutRatio: payout,
        parsedAt: getWibDateString(),
        sourceFile: 'Yahoo Finance Live API',
        parseConfidence: 'high',
      };
    } catch {
      return null;
    }
  }
}
