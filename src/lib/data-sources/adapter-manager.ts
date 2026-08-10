// ============================================================================
// Adapter Manager — Orchestrates primary/fallback data source switching
// Handles: source selection, fallback, quota tracking, health checks, logging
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
  DataSourceLog,
} from './types';
import { ZapiAdapter } from './zapi-adapter';
import { GoApiAdapter } from './goapi-adapter';
import { YahooAdapter } from './yahoo-adapter';
import { IndexAlphaAdapter } from './indexalpha-adapter';

interface AdapterHealth {
  name: string;
  available: boolean;
  lastChecked: string;
  consecutiveFailures: number;
  totalRequests: number;
  totalErrors: number;
}

export class AdapterManager {
  private primary: DataSourceAdapter;
  private fallback: DataSourceAdapter;
  private tertiary: DataSourceAdapter;
  private healthMap: Map<string, AdapterHealth> = new Map();
  private logs: DataSourceLog[] = [];
  private logIdCounter = 0;

  constructor() {
    this.primary = new ZapiAdapter();
    this.fallback = new GoApiAdapter();
    this.tertiary = new YahooAdapter();

    for (const adapter of [this.primary, this.fallback, this.tertiary]) {
      this.healthMap.set(adapter.name, {
        name: adapter.name,
        available: true,
        lastChecked: new Date().toISOString(),
        consecutiveFailures: 0,
        totalRequests: 0,
        totalErrors: 0,
      });
    }
  }

  private log(
    source: string,
    endpoint: string,
    status: 'success' | 'error' | 'fallback',
    responseTimeMs: number,
    recordsReturned: number = 0,
    errorMessage: string | null = null
  ): void {
    const entry: DataSourceLog = {
      id: ++this.logIdCounter,
      timestamp: new Date().toISOString(),
      source,
      endpoint,
      status,
      responseTimeMs,
      errorMessage,
      recordsReturned,
    };
    this.logs.push(entry);

    // Keep only last 1000 logs in memory
    if (this.logs.length > 1000) {
      this.logs = this.logs.slice(-500);
    }

    // Update health tracking
    const health = this.healthMap.get(source);
    if (health) {
      health.totalRequests++;
      health.lastChecked = entry.timestamp;
      if (status === 'error') {
        health.consecutiveFailures++;
        health.totalErrors++;
        // Mark as unavailable after 5 consecutive failures
        if (health.consecutiveFailures >= 5) {
          health.available = false;
          console.warn(`[AdapterManager] ${source} marked unavailable after ${health.consecutiveFailures} consecutive failures`);
        }
      } else {
        health.consecutiveFailures = 0;
        health.available = true;
      }
    }
  }

  /**
   * Check if an adapter result is empty or invalid (e.g. empty array or empty history items)
   */
  private isEmptyResult(result: unknown): boolean {
    if (!result) return true;
    if (Array.isArray(result)) {
      return result.length === 0;
    }
    if (typeof result === 'object') {
      const obj = result as Record<string, unknown>;
      if ('items' in obj && Array.isArray(obj.items)) {
        return obj.items.length === 0;
      }
      if ('data' in obj && Array.isArray(obj.data)) {
        return obj.data.length === 0;
      }
    }
    return false;
  }

  /**
   * Execute a method on primary adapter, falling back to secondary/tertiary if primary fails or returns empty data.
   * The method name must exist on the adapters.
   */
  private async withFallback<T>(
    methodName: string,
    args: unknown[],
    endpointLabel: string
  ): Promise<T> {
    const startTime = Date.now();

    // Try primary
    const primaryHealth = this.healthMap.get(this.primary.name);
    if (primaryHealth?.available !== false) {
      try {
        const method = (this.primary as unknown as Record<string, unknown>)[methodName];
        if (typeof method !== 'function') {
          throw new Error(`Method ${methodName} not found on primary adapter`);
        }
        const result = await (method as (...a: unknown[]) => Promise<T>).apply(this.primary, args);
        if (this.isEmptyResult(result)) {
          throw new Error(`Primary adapter returned empty result`);
        }
        const elapsed = Date.now() - startTime;
        const count = Array.isArray(result) ? result.length : 1;
        this.log(this.primary.name, endpointLabel, 'success', elapsed, count);
        return result;
      } catch (error) {
        const elapsed = Date.now() - startTime;
        const errMsg = error instanceof Error ? error.message : String(error);
        this.log(this.primary.name, endpointLabel, 'error', elapsed, 0, errMsg);
        console.warn(`[AdapterManager] Primary (${this.primary.name}) failed for ${endpointLabel}: ${errMsg}`);
      }
    }

    // Try fallback
    const fallbackStart = Date.now();
    try {
      const method = (this.fallback as unknown as Record<string, unknown>)[methodName];
      if (typeof method !== 'function') {
        throw new Error(`Method ${methodName} not found on fallback adapter`);
      }
      const result = await (method as (...a: unknown[]) => Promise<T>).apply(this.fallback, args);
      if (this.isEmptyResult(result)) {
        throw new Error(`Fallback adapter returned empty result`);
      }
      const elapsed = Date.now() - fallbackStart;
      const count = Array.isArray(result) ? result.length : 1;
      this.log(this.fallback.name, endpointLabel, 'fallback', elapsed, count);
      console.info(`[AdapterManager] Used fallback (${this.fallback.name}) for ${endpointLabel}`);
      return result;
    } catch (error) {
      const elapsed = Date.now() - fallbackStart;
      const errMsg = error instanceof Error ? error.message : String(error);
      this.log(this.fallback.name, endpointLabel, 'error', elapsed, 0, errMsg);
      console.warn(`[AdapterManager] Fallback (${this.fallback.name}) failed for ${endpointLabel}: ${errMsg}`);
    }

    // Try tertiary (Yahoo Finance — free real market prices, no API key needed)
    const tertiaryStart = Date.now();
    try {
      const method = (this.tertiary as unknown as Record<string, unknown>)[methodName];
      if (typeof method === 'function') {
        const result = await (method as (...a: unknown[]) => Promise<T>).apply(this.tertiary, args);
        if (this.isEmptyResult(result)) {
          throw new Error(`Tertiary adapter returned empty result`);
        }
        const elapsed = Date.now() - tertiaryStart;
        const count = Array.isArray(result) ? result.length : 1;
        this.log(this.tertiary.name, endpointLabel, 'fallback', elapsed, count);
        console.info(`[AdapterManager] Used tertiary (${this.tertiary.name}) for ${endpointLabel}`);
        return result;
      }
    } catch (tertiaryError) {
      const elapsed = Date.now() - tertiaryStart;
      const errMsg = tertiaryError instanceof Error ? tertiaryError.message : String(tertiaryError);
      this.log(this.tertiary.name, endpointLabel, 'error', elapsed, 0, errMsg);
      console.warn(`[AdapterManager] Tertiary (${this.tertiary.name}) failed for ${endpointLabel}: ${errMsg}`);
    }

    throw new Error(
      `[AdapterManager] All adapters (Primary: ${this.primary.name}, Fallback: ${this.fallback.name}, Tertiary: ${this.tertiary.name}) failed for ${endpointLabel}.`
    );
  }

  // --- Public API (mirrors DataSourceAdapter) ---

  async getStockSummary(options?: {
    date?: string;
    code?: string;
    length?: number;
    start?: number;
  }): Promise<StockSummary[]> {
    return this.withFallback('getStockSummary', [options], 'stock-summary');
  }

  async getStockHistory(
    code: string,
    options?: { from?: string; to?: string; length?: number }
  ): Promise<StockHistory> {
    return this.withFallback('getStockHistory', [code, options], `stock-history/${code}`);
  }

  async getIndexSummary(options?: { date?: string }): Promise<IndexSummary[]> {
    return this.withFallback('getIndexSummary', [options], 'index-summary');
  }

  async getIndexConstituents(indexCode: string): Promise<IndexConstituent[]> {
    // For index constituents, GoAPI is actually the preferred source (Zapi doesn't have this endpoint)
    // So we reverse the order: try GoAPI first, then check local JSON fallback
    const startTime = Date.now();

    try {
      const result = await this.fallback.getIndexConstituents(indexCode);
      const elapsed = Date.now() - startTime;
      this.log(this.fallback.name, `index/${indexCode}/items`, 'success', elapsed, result.length);
      return result;
    } catch (goApiError) {
      const elapsed = Date.now() - startTime;
      const errMsg = goApiError instanceof Error ? goApiError.message : String(goApiError);
      this.log(this.fallback.name, `index/${indexCode}/items`, 'error', elapsed, 0, errMsg);
      console.warn(`[AdapterManager] GoAPI failed for index constituents: ${errMsg}`);
    }

    // Try primary (which will also fail for Zapi, but let's be consistent)
    try {
      const result = await this.primary.getIndexConstituents(indexCode);
      const elapsed = Date.now() - startTime;
      this.log(this.primary.name, `index/${indexCode}/items`, 'fallback', elapsed, result.length);
      return result;
    } catch {
      // Both APIs failed — this is expected for Zapi, so return empty
      // The ISSI universe service will handle loading from local JSON file
      console.warn(`[AdapterManager] No API source available for ${indexCode} constituents. Using local fallback.`);
      return [];
    }
  }

  async getBrokerSummary(options?: {
    date?: string;
    code?: string;
    length?: number;
  }): Promise<BrokerSummary[]> {
    // Try Index Alpha specifically for stock-level broker summaries if key is set
    const indexAlpha = new IndexAlphaAdapter();
    if (await indexAlpha.isAvailable() && options?.code) {
      try {
        const start = Date.now();
        const result = await indexAlpha.getBrokerSummary(options);
        if (result && result.length > 0) {
          const elapsed = Date.now() - start;
          // Log success to metrics log
          this.log(indexAlpha.name, `broker-summary/${options.code}`, 'success', elapsed, result.length);
          return result;
        }
      } catch (err) {
        console.warn(`[AdapterManager] Index Alpha broker summary failed: ${err instanceof Error ? err.message : String(err)}. Falling back...`);
      }
    }
    return this.withFallback('getBrokerSummary', [options], `broker-summary${options?.code ? '/' + options.code : ''}`);
  }

  async getForeignFlow(options?: {
    date?: string;
    code?: string;
    sort?: string;
    length?: number;
  }): Promise<ForeignFlow[]> {
    // Try Index Alpha specifically for stock-level foreign flow if key is set
    const indexAlpha = new IndexAlphaAdapter();
    if (await indexAlpha.isAvailable() && options?.code) {
      try {
        const start = Date.now();
        const result = await indexAlpha.getForeignFlow(options);
        if (result && result.length > 0) {
          const elapsed = Date.now() - start;
          this.log(indexAlpha.name, `foreign-flow/${options.code}`, 'success', elapsed, result.length);
          return result;
        }
      } catch (err) {
        console.warn(`[AdapterManager] Index Alpha foreign flow failed: ${err instanceof Error ? err.message : String(err)}. Falling back...`);
      }
    }
    return this.withFallback('getForeignFlow', [options], 'foreign-flow');
  }

  async getExchangeMembers(options?: {
    code?: string;
    view?: string;
  }): Promise<Record<string, unknown>> {
    return this.withFallback('getExchangeMembers', [options], 'brokers');
  }

  async getCompanyProfile(code: string): Promise<CompanyProfile> {
    return this.withFallback('getCompanyProfile', [code], `company-profile/${code}`);
  }

  async getCompanies(options?: {
    code?: string;
    length?: number;
    start?: number;
  }): Promise<Record<string, unknown>[]> {
    return this.withFallback('getCompanies', [options], 'companies');
  }

  async getFinancialReportLinks(
    year: number,
    options?: { period?: string; code?: string }
  ): Promise<FinancialReportLink[]> {
    return this.withFallback('getFinancialReportLinks', [year, options], `financial-report/${year}`);
  }

  async getMarketActivity(
    type: 'suspend' | 'relisting' | 'uma'
  ): Promise<Record<string, unknown>> {
    return this.withFallback('getMarketActivity', [type], `market-activity/${type}`);
  }

  // --- Health & Diagnostics ---

  async checkHealth(): Promise<Record<string, AdapterHealth>> {
    const results: Record<string, AdapterHealth> = {};

    for (const [name, adapter] of [
      [this.primary.name, this.primary] as const,
      [this.fallback.name, this.fallback] as const,
    ]) {
      const health = this.healthMap.get(name)!;
      try {
        const available = await adapter.isAvailable();
        health.available = available;
        health.lastChecked = new Date().toISOString();
        if (available) health.consecutiveFailures = 0;
      } catch {
        health.available = false;
        health.lastChecked = new Date().toISOString();
      }
      results[name] = { ...health };
    }

    return results;
  }

  getRecentLogs(count: number = 50): DataSourceLog[] {
    return this.logs.slice(-count);
  }

  getHealthStatus(): Record<string, AdapterHealth> {
    const results: Record<string, AdapterHealth> = {};
    for (const [name, health] of this.healthMap) {
      results[name] = { ...health };
    }
    return results;
  }
}

// Singleton instance
let _instance: AdapterManager | null = null;

export function getAdapterManager(): AdapterManager {
  if (!_instance) {
    _instance = new AdapterManager();
  }
  return _instance;
}
