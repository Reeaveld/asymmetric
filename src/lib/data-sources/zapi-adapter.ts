// ============================================================================
// Zapi (zpi.web.id) Data Source Adapter — Primary Source
// Docs: https://zpi.web.id/api/finance/idx/llms.txt
// Free tier: 2,000 req/month, 60 req/min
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
  CompanyDividend,
  CompanyShareholder,
  CompanySubsidiary,
  FinancialReportLink,
} from './types';

const BASE_URL = 'https://api.zpi.web.id/v1/finance:idx';

// Rate limiter: 60 req/min for free tier
class RateLimiter {
  private timestamps: number[] = [];
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number = 55, windowMs: number = 60000) {
    // Use 55 instead of 60 for safety margin
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  async waitIfNeeded(): Promise<void> {
    const now = Date.now();
    this.timestamps = this.timestamps.filter(t => now - t < this.windowMs);

    if (this.timestamps.length >= this.maxRequests) {
      const oldestInWindow = this.timestamps[0];
      const waitTime = this.windowMs - (now - oldestInWindow) + 100; // +100ms buffer
      console.log(`[Zapi RateLimiter] Throttling: waiting ${waitTime}ms`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }

    this.timestamps.push(Date.now());
  }
}

const rateLimiter = new RateLimiter();

async function fetchZapi<T>(
  endpoint: string,
  params: Record<string, string | number | undefined> = {},
  retries: number = 3
): Promise<T> {
  const apiKey = process.env.ZAPI_KEY;
  if (!apiKey) {
    throw new Error('[Zapi] ZAPI_KEY environment variable is not set. Register at https://zpi.web.id/dashboard/keys');
  }

  await rateLimiter.waitIfNeeded();

  const url = new URL(`${BASE_URL}/${endpoint}`);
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
          'x-api-key': apiKey,
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(30000), // 30s timeout
      });

      if (!response.ok) {
        const text = await response.text().catch(() => 'No response body');
        if (response.status === 429) {
          // Rate limited — wait and retry
          const waitTime = Math.min(2000 * Math.pow(2, attempt - 1), 30000);
          console.warn(`[Zapi] Rate limited (429). Retrying in ${waitTime}ms... (attempt ${attempt}/${retries})`);
          await new Promise(resolve => setTimeout(resolve, waitTime));
          continue;
        }
        throw new Error(`[Zapi] HTTP ${response.status}: ${text}`);
      }

      const data = await response.json();
      return data as T;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < retries) {
        const waitTime = 1000 * Math.pow(2, attempt - 1);
        console.warn(`[Zapi] Request failed (attempt ${attempt}/${retries}): ${lastError.message}. Retrying in ${waitTime}ms...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
  }

  throw lastError || new Error('[Zapi] Unknown error after all retries');
}

// --- Response type interfaces (raw Zapi responses) ---

interface ZapiStockSummaryResponse {
  data: Array<{
    StockCode: string;
    StockName: string;
    Date: string;
    OpenPrice: number;
    High: number;
    Low: number;
    Close: number;
    Previous: number;
    Change: number;
    Volume: number;
    Value: number;
    Frequency: number;
    ForeignBuy: number;
    ForeignSell: number;
    ListedShares: number;
  }>;
  recordsTotal: number;
}

interface ZapiStockHistoryResponse {
  code: string;
  name: string;
  from: string;
  to: string;
  count: number;
  items: Array<{
    date: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    value: number;
    frequency: number;
    previous: number;
    change: number;
    foreignBuyShares: number;
    foreignSellShares: number;
    netForeignShares: number;
    foreignBuyValue: number;
    foreignSellValue: number;
    netForeignValue: number;
    listedShares: number;
  }>;
}

interface ZapiIndexSummaryResponse {
  data: Array<{
    IndexCode: string;
    Date: string;
    Close: number;
    Previous: number;
    Change: number;
    Highest: number;
    Lowest: number;
    Volume: number;
    Value: number;
    Frequency: number;
    MarketCapital: number;
    NumberOfStock: number;
  }>;
  recordsTotal: number;
}

interface ZapiBrokerSummaryResponse {
  data: Array<{
    IDFirm: string;
    FirmName: string;
    Date: string;
    Volume: number;
    Value: number;
    Frequency: number;
  }>;
  recordsTotal: number;
}

interface ZapiForeignFlowResponse {
  data: Array<{
    code: string;
    name: string;
    close: number;
    volume: number;
    value: number;
    foreignBuyShares: number;
    foreignSellShares: number;
    netForeignShares: number;
  }>;
  date: string;
  total: number;
}

interface ZapiCompanyProfileResponse {
  code: string;
  name: string;
  sector: string;
  subSector: string;
  industry: string;
  subIndustry: string;
  listingBoard: string;
  listingDate: string;
  mainBusiness: string;
  website: string;
  address: string;
  phone: string;
  email: string;
  logo: string;
  shareholders: Array<{
    name: string;
    shares: number;
    sharePct: number;
    category: string;
  }>;
  dividends: Array<{
    type: string;
    bookYear: string;
    cashPerShare: number;
    exDate: string;
    recordDate: string;
    paymentDate: string;
  }>;
  subsidiaries: Array<{
    name: string;
    business: string;
    location: string;
    ownershipPct: number;
    totalAssets: number;
  }>;
}

interface ZapiFinancialReportResponse {
  data: Array<{
    KodeEmiten: string;
    NamaEmiten: string;
    Report_Year: string;
    Report_Period: string;
    Attachments: Array<{
      File_Name: string;
      File_Path: string;
      File_Type: string;
      File_Size: number;
    }>;
  }>;
  recordsTotal: number;
}

interface ZapiBrokersResponse {
  code: string;
  name: string;
  category: string;
  memberStatus: string;
  foreignOwnershipPct: number;
  license: string;
}

// --- Adapter Implementation ---

export class ZapiAdapter implements DataSourceAdapter {
  name = 'Zapi (zpi.web.id)';

  async isAvailable(): Promise<boolean> {
    try {
      // Lightweight check — fetch 1 index summary
      await fetchZapi('index-summary', { length: 1 });
      return true;
    } catch {
      console.error('[Zapi] Availability check failed');
      return false;
    }
  }

  async getStockSummary(options?: {
    date?: string;
    code?: string;
    length?: number;
    start?: number;
  }): Promise<StockSummary[]> {
    const response = await fetchZapi<ZapiStockSummaryResponse>('stock-summary', {
      date: options?.date,
      code: options?.code,
      length: options?.length ?? 1000,
      start: options?.start ?? 0,
    });

    return response.data.map(item => ({
      stockCode: item.StockCode,
      stockName: item.StockName,
      date: item.Date,
      openPrice: item.OpenPrice,
      high: item.High,
      low: item.Low,
      close: item.Close,
      previous: item.Previous,
      change: item.Change,
      volume: item.Volume,
      value: item.Value,
      frequency: item.Frequency,
      foreignBuy: item.ForeignBuy,
      foreignSell: item.ForeignSell,
      listedShares: item.ListedShares,
    }));
  }

  async getStockHistory(
    code: string,
    options?: { from?: string; to?: string; length?: number }
  ): Promise<StockHistory> {
    const response = await fetchZapi<ZapiStockHistoryResponse>('stock-history', {
      code,
      from: options?.from,
      to: options?.to,
      length: options?.length,
    });

    return {
      code: response.code,
      name: response.name,
      from: response.from,
      to: response.to,
      count: response.count,
      items: response.items.map((item): StockHistoryItem => ({
        date: item.date,
        open: item.open,
        high: item.high,
        low: item.low,
        close: item.close,
        volume: item.volume,
        value: item.value,
        frequency: item.frequency,
        previous: item.previous,
        change: item.change,
        foreignBuyShares: item.foreignBuyShares,
        foreignSellShares: item.foreignSellShares,
        netForeignShares: item.netForeignShares,
        foreignBuyValue: item.foreignBuyValue,
        foreignSellValue: item.foreignSellValue,
        netForeignValue: item.netForeignValue,
        listedShares: item.listedShares,
      })),
    };
  }

  async getIndexSummary(options?: { date?: string }): Promise<IndexSummary[]> {
    const response = await fetchZapi<ZapiIndexSummaryResponse>('index-summary', {
      date: options?.date,
      length: 50,
    });

    return response.data.map(item => ({
      indexCode: item.IndexCode,
      date: item.Date,
      close: item.Close,
      previous: item.Previous,
      change: item.Change,
      highest: item.Highest,
      lowest: item.Lowest,
      volume: item.Volume,
      value: item.Value,
      frequency: item.Frequency,
      marketCapital: item.MarketCapital,
      numberOfStock: item.NumberOfStock,
    }));
  }

  async getIndexConstituents(_indexCode: string): Promise<IndexConstituent[]> {
    // Zapi does NOT have a direct index constituent endpoint.
    // We fall back to GoAPI for this, or use a manual JSON list.
    // This method throws to trigger fallback behavior in AdapterManager.
    throw new Error(
      '[Zapi] Index constituents endpoint not available. Use GoAPI or manual list as fallback.'
    );
  }

  async getBrokerSummary(options?: {
    date?: string;
    length?: number;
  }): Promise<BrokerSummary[]> {
    const response = await fetchZapi<ZapiBrokerSummaryResponse>('broker-summary', {
      date: options?.date,
      length: options?.length ?? 100,
      start: 0,
    });

    return response.data.map(item => ({
      date: item.Date,
      brokerCode: item.IDFirm,
      brokerName: item.FirmName,
      volume: item.Volume,
      value: item.Value,
      frequency: item.Frequency,
    }));
  }

  async getForeignFlow(options?: {
    date?: string;
    code?: string;
    sort?: string;
    length?: number;
  }): Promise<ForeignFlow[]> {
    const response = await fetchZapi<ZapiForeignFlowResponse>('foreign-flow', {
      date: options?.date,
      code: options?.code,
      sort: options?.sort ?? 'net',
      length: options?.length ?? 200,
      start: 0,
    });

    return response.data.map(item => ({
      date: response.date,
      code: item.code,
      name: item.name,
      close: item.close,
      volume: item.volume,
      value: item.value,
      foreignBuyShares: item.foreignBuyShares,
      foreignSellShares: item.foreignSellShares,
      netForeignShares: item.netForeignShares,
    }));
  }

  async getExchangeMembers(options?: {
    code?: string;
    view?: string;
  }): Promise<Record<string, unknown>> {
    const response = await fetchZapi<ZapiBrokersResponse | Record<string, unknown>>('brokers', {
      code: options?.code,
      view: options?.view ?? 'list',
    });
    return response as Record<string, unknown>;
  }

  async getCompanyProfile(code: string): Promise<CompanyProfile> {
    const response = await fetchZapi<ZapiCompanyProfileResponse>('company-profile', { code });

    return {
      code: response.code,
      name: response.name,
      sector: response.sector,
      subSector: response.subSector,
      industry: response.industry,
      subIndustry: response.subIndustry,
      listingBoard: response.listingBoard,
      listingDate: response.listingDate,
      mainBusiness: response.mainBusiness,
      website: response.website,
      address: response.address,
      phone: response.phone,
      email: response.email,
      logo: response.logo,
      shareholders: (response.shareholders || []).map((sh): CompanyShareholder => ({
        name: sh.name,
        shares: sh.shares,
        sharePct: sh.sharePct,
        category: sh.category,
      })),
      dividends: (response.dividends || []).map((d): CompanyDividend => ({
        type: d.type,
        bookYear: d.bookYear,
        cashPerShare: d.cashPerShare,
        exDate: d.exDate,
        recordDate: d.recordDate,
        paymentDate: d.paymentDate,
      })),
      subsidiaries: (response.subsidiaries || []).map((s): CompanySubsidiary => ({
        name: s.name,
        business: s.business,
        location: s.location,
        ownershipPct: s.ownershipPct,
        totalAssets: s.totalAssets,
      })),
    };
  }

  async getCompanies(options?: {
    code?: string;
    length?: number;
    start?: number;
  }): Promise<Record<string, unknown>[]> {
    const response = await fetchZapi<{ data: Record<string, unknown>[] }>('companies', {
      code: options?.code,
      length: options?.length ?? 1000,
      start: options?.start ?? 0,
    });
    return response.data;
  }

  async getFinancialReportLinks(
    year: number,
    options?: { period?: string; code?: string }
  ): Promise<FinancialReportLink[]> {
    const response = await fetchZapi<ZapiFinancialReportResponse>('financial-report', {
      year,
      period: options?.period ?? 'audit',
      code: options?.code,
      length: 1000,
      start: 0,
    });

    return response.data.map(item => ({
      code: item.KodeEmiten,
      name: item.NamaEmiten,
      year: parseInt(item.Report_Year),
      period: item.Report_Period.toLowerCase() as FinancialReportLink['period'],
      attachments: (item.Attachments || []).map(att => ({
        fileName: att.File_Name,
        filePath: att.File_Path,
        fileType: att.File_Type,
        fileSize: att.File_Size,
      })),
    }));
  }

  async getMarketActivity(
    type: 'suspend' | 'relisting' | 'uma'
  ): Promise<Record<string, unknown>> {
    return fetchZapi<Record<string, unknown>>('market-activity', { type });
  }

  // --- Additional Zapi-specific methods ---

  async getStockHistoryBatch(
    code: string,
    fromDate: string,
    toDate: string
  ): Promise<StockHistory> {
    return this.getStockHistory(code, { from: fromDate, to: toDate });
  }

  async getTopMovers(
    type: 'gainer' | 'loser' | 'volume' | 'value' | 'frequent',
    count: number = 10
  ): Promise<Record<string, unknown>[]> {
    const response = await fetchZapi<{ data: Record<string, unknown>[] }>('top-movers', {
      type,
      resultCount: count,
    });
    return response.data;
  }

  async getCalendar(
    date?: string,
    range: 'm' | 'd' = 'm'
  ): Promise<Record<string, unknown>> {
    return fetchZapi<Record<string, unknown>>('calendar', { date, range });
  }

  async getRawPassthrough(
    path: string,
    query?: string
  ): Promise<Record<string, unknown>> {
    return fetchZapi<Record<string, unknown>>('raw', { path, query });
  }
}
