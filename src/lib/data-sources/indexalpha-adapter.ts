// ============================================================================
// Index Alpha API Data Source Adapter — Specialized Broker Summary & Foreign Flow
// Docs: https://indexalpha.id
// Used for: Premium broker summary analytics & concentration calculations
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

const BASE_URL = 'https://api.indexalpha.id';

interface IndexAlphaBrokerSummaryItem {
  code: string;
  buy_freq: number;
  buy_volume: number;
  buy_value: number;
  sell_freq: number;
  sell_volume: number;
  sell_value: number;
  buy_avg: number;
  sell_avg: number;
}

interface IndexAlphaResponse<T> {
  success: boolean;
  data: T;
  error: string | null;
}

async function fetchIndexAlpha<T>(
  path: string,
  params: Record<string, string | number | undefined> = {},
  retries: number = 3
): Promise<T> {
  const apiKey = process.env.INDEXALPHA_KEY;
  if (!apiKey || apiKey.includes('your_')) {
    throw new Error('[Index Alpha] INDEXALPHA_KEY environment variable is not set or is a placeholder. Register at https://indexalpha.id');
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
          'Authorization': `Bearer ${apiKey}`,
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(20000), // 20s timeout
      });

      if (!response.ok) {
        const text = await response.text().catch(() => 'No response body');
        throw new Error(`[Index Alpha] HTTP ${response.status}: ${text}`);
      }

      const resJson = (await response.json()) as IndexAlphaResponse<T>;
      if (!resJson.success) {
        throw new Error(`[Index Alpha] API Error: ${resJson.error || 'Unknown error'}`);
      }

      return resJson.data;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < retries) {
        const waitTime = 1000 * Math.pow(2, attempt - 1);
        console.warn(`[Index Alpha] Request failed (attempt ${attempt}/${retries}): ${lastError.message}. Retrying in ${waitTime}ms...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
  }

  throw lastError || new Error('[Index Alpha] Unknown error after all retries');
}

export class IndexAlphaAdapter implements DataSourceAdapter {
  name = 'Index Alpha (Broker Summary)';

  async isAvailable(): Promise<boolean> {
    const apiKey = process.env.INDEXALPHA_KEY;
    return !!(apiKey && !apiKey.includes('your_'));
  }

  async getStockSummary(): Promise<StockSummary[]> {
    throw new Error('[Index Alpha] getStockSummary not supported. Use Yahoo/zAPI.');
  }

  async getStockHistory(): Promise<StockHistory> {
    throw new Error('[Index Alpha] getStockHistory not supported. Use Yahoo/zAPI.');
  }

  async getIndexSummary(): Promise<IndexSummary[]> {
    throw new Error('[Index Alpha] getIndexSummary not supported.');
  }

  async getIndexConstituents(): Promise<IndexConstituent[]> {
    throw new Error('[Index Alpha] getIndexConstituents not supported.');
  }

  async getBrokerSummary(options?: {
    date?: string;
    code?: string;
    length?: number;
  }): Promise<BrokerSummary[]> {
    const ticker = options?.code;
    if (!ticker) {
      throw new Error('[Index Alpha] Ticker code is required for broker-summary fetch');
    }

    const targetDate = options?.date || getWibDateString();
    
    // Index Alpha expects format: YYYY-MM-DD
    const formattedDate = targetDate.includes('-') 
      ? targetDate 
      : `${targetDate.slice(0, 4)}-${targetDate.slice(4, 6)}-${targetDate.slice(6, 8)}`;

    const data = await fetchIndexAlpha<IndexAlphaBrokerSummaryItem[]>('/stocks/broker-summary', {
      ticker: ticker.toUpperCase(),
      from: formattedDate,
      to: formattedDate,
      investor: 'all',
    });

    return (data || []).map((item): BrokerSummary => {
      const volume = item.buy_volume + item.sell_volume;
      const value = item.buy_value + item.sell_value;
      const freq = item.buy_freq + item.sell_freq;

      return {
        date: targetDate,
        brokerCode: item.code,
        brokerName: '',
        volume,
        value,
        frequency: freq,
        buyVolume: item.buy_volume,
        buyValue: item.buy_value,
        buyFrequency: item.buy_freq,
        sellVolume: item.sell_volume,
        sellValue: item.sell_value,
        sellFrequency: item.sell_freq,
        netVolume: item.buy_volume - item.sell_volume,
        netValue: item.buy_value - item.sell_value,
      };
    });
  }

  async getForeignFlow(options?: {
    date?: string;
    code?: string;
  }): Promise<ForeignFlow[]> {
    const ticker = options?.code;
    if (!ticker) {
      throw new Error('[Index Alpha] Ticker code is required for foreign-flow fetch');
    }

    const targetDate = options?.date || getWibDateString();
    const formattedDate = targetDate.includes('-') 
      ? targetDate 
      : `${targetDate.slice(0, 4)}-${targetDate.slice(4, 6)}-${targetDate.slice(6, 8)}`;

    // Call foreign-flow endpoint
    const response = await fetchIndexAlpha<{
      foreign_buy: number;
      foreign_sell: number;
      net_foreign: number;
    }>('/foreign-flow', {
      ticker: ticker.toUpperCase(),
      from: formattedDate,
      to: formattedDate,
    });

    if (!response) return [];

    // Query close price from stock_daily to calculate approximate shares if needed
    let closePrice = 0;
    try {
      const { getDb } = await import('../db/connection');
      const db = getDb();
      const daily = db.prepare('SELECT close FROM stock_daily WHERE stock_code = ? AND date = ?').get(ticker.toUpperCase(), formattedDate) as { close: number } | undefined;
      if (daily) {
        closePrice = daily.close;
      }
    } catch (dbErr) {
      console.warn('[IndexAlpha] Could not fetch close price from DB:', dbErr);
    }

    // Fallback close price to avoid division by zero or invalid values
    if (closePrice <= 0) {
      closePrice = 1; // fallback
    }

    const buyShares = Math.round(response.foreign_buy / closePrice);
    const sellShares = Math.round(response.foreign_sell / closePrice);
    const netShares = Math.round(response.net_foreign / closePrice);

    return [{
      date: targetDate,
      code: ticker.toUpperCase(),
      name: '',
      close: closePrice === 1 ? 0 : closePrice,
      volume: 0,
      value: response.foreign_buy + response.foreign_sell, // total value
      foreignBuyShares: buyShares,
      foreignSellShares: sellShares,
      netForeignShares: netShares,
    }];
  }

  async getExchangeMembers(): Promise<Record<string, unknown>> {
    throw new Error('[Index Alpha] getExchangeMembers not supported.');
  }

  async getCompanyProfile(): Promise<CompanyProfile> {
    throw new Error('[Index Alpha] getCompanyProfile not supported.');
  }

  async getCompanies(): Promise<Record<string, unknown>[]> {
    throw new Error('[Index Alpha] getCompanies not supported.');
  }

  async getFinancialReportLinks(): Promise<FinancialReportLink[]> {
    throw new Error('[Index Alpha] getFinancialReportLinks not supported.');
  }

  async getMarketActivity(): Promise<Record<string, unknown>> {
    throw new Error('[Index Alpha] getMarketActivity not supported.');
  }
}
