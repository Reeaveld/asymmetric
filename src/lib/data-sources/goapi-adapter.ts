// ============================================================================
// GoAPI.io Data Source Adapter — Secondary/Fallback Source
// Docs: https://api.goapi.io (Swagger)
// Used primarily for: ISSI constituent list, fallback OHLCV
// ============================================================================

import type {
  DataSourceAdapter,
  StockSummary,
  StockHistory,
  IndexSummary,
  IndexConstituent,
  BrokerSummary,
  ForeignFlow,
  CompanyProfile,
  FinancialReportLink,
} from './types';

import { getWibDateString } from '../utils/timezone';

export function parsePriceNumber(val: unknown): number {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (val === null || val === undefined) return 0;
  let s = String(val).trim();
  if (s === '' || s === '-' || s === 'null' || s === 'undefined') return 0;

  // Strip currency symbols and extraneous whitespace
  s = s.replace(/Rp\s?/gi, '').replace(/\s+/g, '');

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');

  if (hasDot && hasComma) {
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Indonesian format e.g. "1.250,50" -> remove dots, replace comma with dot
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // US format e.g. "1,250.50" -> remove commas
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length !== 3) {
      // Decimal comma e.g. "1250,50" -> replace with dot
      s = s.replace(',', '.');
    } else {
      // Thousands comma e.g. "1,250" or "1,250,000" -> remove commas
      s = s.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = s.split('.');
    if (parts.length > 2) {
      // Multiple dots e.g. "1.250.000" -> thousands separators
      s = s.replace(/\./g, '');
    }
  }

  const num = parseFloat(s);
  return isNaN(num) ? 0 : num;
}

const BASE_URL = 'https://api.goapi.io/stock/idx';

async function fetchGoApi<T>(
  path: string,
  params: Record<string, string | number | undefined> = {},
  retries: number = 3
): Promise<T> {
  const apiKey = process.env.GOAPI_KEY;
  if (!apiKey || apiKey.includes('your_')) {
    throw new Error('[GoAPI] GOAPI_KEY environment variable is not set or is a placeholder. Register at https://goapi.io');
  }

  const url = new URL(`${BASE_URL}${path}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  });

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url.toString(), {
        headers: {
          'Authorization': apiKey,
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(30000),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => 'No response body');
        if (response.status === 429) {
          const waitTime = Math.min(2000 * Math.pow(2, attempt - 1), 30000);
          console.warn(`[GoAPI] Rate limited (429). Retrying in ${waitTime}ms...`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
          continue;
        }
        throw new Error(`[GoAPI] HTTP ${response.status}: ${text}`);
      }

      const data = await response.json();

      // GoAPI wraps responses in { status, message, data }
      if (data.status === 'error' || data.status === false) {
        throw new Error(`[GoAPI] API Error: ${data.message || 'Unknown error'}`);
      }

      return (data.data || data) as T;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < retries) {
        const waitTime = 1000 * Math.pow(2, attempt - 1);
        console.warn(`[GoAPI] Request failed (attempt ${attempt}/${retries}): ${lastError.message}. Retrying in ${waitTime}ms...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
  }

  throw lastError || new Error('[GoAPI] Unknown error after all retries');
}

// --- Response types ---

interface GoApiHistoricalItem {
  date: string;
  open: number | string;
  high: number | string;
  low: number | string;
  close: number | string;
  volume: number | string;
  [key: string]: unknown;
}

interface GoApiIndexItem {
  ticker: string;
  name?: string;
  [key: string]: unknown;
}

export class GoApiAdapter implements DataSourceAdapter {
  name = 'GoAPI.io';

  async isAvailable(): Promise<boolean> {
    try {
      await fetchGoApi('/companies', {}, 1);
      return true;
    } catch {
      console.error('[GoAPI] Availability check failed');
      return false;
    }
  }

  async getStockSummary(_options?: {
    date?: string;
    code?: string;
    length?: number;
    start?: number;
  }): Promise<StockSummary[]> {
    if (_options?.code) {
      const resData = await fetchGoApi<Record<string, unknown>>(`/prices`, {
        symbols: _options.code,
      });
      
      // Unwrap nested GoAPI response formats ({ results: [...] }, { data: [...] }, or [...])
      let items: Record<string, unknown>[] = [];
      if (Array.isArray(resData)) {
        items = resData as Record<string, unknown>[];
      } else if (resData && typeof resData === 'object') {
        const inner = resData.results || resData.data || resData.prices || resData.items;
        if (Array.isArray(inner)) {
          items = inner as Record<string, unknown>[];
        } else {
          items = [resData];
        }
      }

      return items.map((item: Record<string, unknown>) => {
        const close = parsePriceNumber(item.close ?? item.last_price ?? item.last ?? item.price ?? 0);
        const prev = parsePriceNumber(item.previous ?? item.previous_close ?? item.prev_close ?? 0);
        const change = parsePriceNumber(item.change ?? (close && prev ? close - prev : 0));

        return {
          stockCode: String(item.ticker || item.symbol || item.code || _options.code).toUpperCase(),
          stockName: String(item.company_name || item.name || ''),
          date: getWibDateString(),
          openPrice: parsePriceNumber(item.open ?? item.open_price ?? 0),
          high: parsePriceNumber(item.high ?? item.high_price ?? 0),
          low: parsePriceNumber(item.low ?? item.low_price ?? 0),
          close,
          previous: prev,
          change,
          volume: parsePriceNumber(item.volume ?? 0),
          value: parsePriceNumber(item.value ?? 0),
          frequency: parsePriceNumber(item.frequency ?? 0),
          foreignBuy: 0,
          foreignSell: 0,
          listedShares: parsePriceNumber(item.listed_shares ?? item.shares ?? 0),
        };
      });
    }
    throw new Error('[GoAPI] Batch stock summary not efficiently supported. Use Zapi as primary.');
  }

  async getStockHistory(
    code: string,
    options?: { from?: string; to?: string; length?: number }
  ): Promise<StockHistory> {
    const params: Record<string, string | number | undefined> = {};
    if (options?.from) params.date_from = options.from;
    if (options?.to) params.date_to = options.to;

    const items = await fetchGoApi<GoApiHistoricalItem[]>(`/${code}/historical`, params);

    return {
      code,
      name: '', // GoAPI historical doesn't include name
      from: options?.from || '',
      to: options?.to || '',
      count: items.length,
      items: (items || []).map(item => ({
        date: item.date,
        open: parsePriceNumber(item.open),
        high: parsePriceNumber(item.high),
        low: parsePriceNumber(item.low),
        close: parsePriceNumber(item.close),
        volume: parsePriceNumber(item.volume),
        value: parsePriceNumber(item.value ?? 0),
        frequency: parsePriceNumber(item.frequency ?? 0),
        previous: parsePriceNumber(item.previous ?? 0),
        change: parsePriceNumber(item.change ?? 0),
        foreignBuyShares: 0,
        foreignSellShares: 0,
        netForeignShares: 0,
        foreignBuyValue: 0,
        foreignSellValue: 0,
        netForeignValue: 0,
        listedShares: 0,
      })),
    };
  }

  async getIndexSummary(): Promise<IndexSummary[]> {
    const data = await fetchGoApi<Record<string, unknown>[]>('/indices');
    return (data || []).map((item: Record<string, unknown>) => ({
      indexCode: String(item.code || item.symbol || ''),
      date: new Date().toISOString(),
      close: Number(item.close || item.value || 0),
      previous: Number(item.previous || 0),
      change: Number(item.change || 0),
      highest: Number(item.high || 0),
      lowest: Number(item.low || 0),
      volume: Number(item.volume || 0),
      value: Number(item.value || 0),
      frequency: 0,
      marketCapital: 0,
      numberOfStock: 0,
    }));
  }

  async getIndexConstituents(indexCode: string): Promise<IndexConstituent[]> {
    // This is the KEY endpoint we use GoAPI for
    const data = await fetchGoApi<GoApiIndexItem[]>(`/index/${indexCode}/items`);

    return (data || []).map((item) => ({
      stockCode: item.ticker || String(item),
      stockName: item.name || '',
      indexCode,
      lastUpdated: new Date().toISOString(),
    }));
  }

  async getBrokerSummary(options?: {
    date?: string;
    code?: string;
    length?: number;
  }): Promise<BrokerSummary[]> {
    throw new Error('[GoAPI] Broker summary endpoint not available. Use Zapi.');
  }

  async getForeignFlow(): Promise<ForeignFlow[]> {
    throw new Error('[GoAPI] Foreign flow endpoint not available. Use Zapi.');
  }

  async getExchangeMembers(): Promise<Record<string, unknown>> {
    throw new Error('[GoAPI] Exchange members endpoint not available. Use Zapi.');
  }

  async getCompanyProfile(code: string): Promise<CompanyProfile> {
    const data = await fetchGoApi<Record<string, unknown>>(`/${code}/profile`);
    return {
      code,
      name: String(data.name || data.company_name || ''),
      sector: String(data.sector || ''),
      subSector: String(data.sub_sector || ''),
      industry: String(data.industry || ''),
      subIndustry: String(data.sub_industry || ''),
      listingBoard: String(data.listing_board || ''),
      listingDate: String(data.listing_date || ''),
      mainBusiness: String(data.main_business || ''),
      website: String(data.website || ''),
      address: String(data.address || ''),
      phone: String(data.phone || ''),
      email: String(data.email || ''),
      logo: '',
      shareholders: [],
      dividends: [],
      subsidiaries: [],
    };
  }

  async getCompanies(): Promise<Record<string, unknown>[]> {
    return fetchGoApi<Record<string, unknown>[]>('/companies');
  }

  async getFinancialReportLinks(): Promise<FinancialReportLink[]> {
    throw new Error('[GoAPI] Financial report links not available. Use Zapi.');
  }

  async getMarketActivity(): Promise<Record<string, unknown>> {
    throw new Error('[GoAPI] Market activity endpoint not available. Use Zapi.');
  }
}
