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
    // GoAPI dinonaktifkan karena berbayar, per keputusan tanggal hari ini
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

    // Define adapter execution order dynamically based on the endpoint method
    // GoAPI dinonaktifkan karena berbayar, per keputusan tanggal hari ini.
    const order: DataSourceAdapter[] = [];
    
    if (methodName === 'getStockSummary' || methodName === 'getStockHistory') {
      // Prioritas 1: Yahoo Finance (tertiary), Prioritas 2: zAPI (primary)
      order.push(this.tertiary, this.primary);
    } else {
      // Prioritas: zAPI (primary) only. Yahoo tidak mendukung data non-OHLCV di sini.
      order.push(this.primary);
    }

    let lastError: Error | null = null;

    for (let i = 0; i < order.length; i++) {
      const adapter = order[i];
      const adapterStart = Date.now();
      
      const health = this.healthMap.get(adapter.name);
      if (health && health.available === false) {
        continue;
      }

      try {
        const method = (adapter as unknown as Record<string, unknown>)[methodName];
        if (typeof method !== 'function') {
          throw new Error(`Method ${methodName} not found on adapter ${adapter.name}`);
        }

        const result = await (method as (...a: unknown[]) => Promise<T>).apply(adapter, args);
        if (this.isEmptyResult(result)) {
          throw new Error(`Adapter ${adapter.name} returned empty result`);
        }

        const elapsed = Date.now() - adapterStart;
        const count = Array.isArray(result) ? result.length : 1;
        
        // Log status: 'success' for first choice, 'fallback' for subsequent choices
        const status = i === 0 ? 'success' : 'fallback';
        this.log(adapter.name, endpointLabel, status, elapsed, count);
        return result;
      } catch (error) {
        const elapsed = Date.now() - adapterStart;
        const errMsg = error instanceof Error ? error.message : String(error);
        this.log(adapter.name, endpointLabel, 'error', elapsed, 0, errMsg);
        console.warn(`[AdapterManager] Adapter ${adapter.name} failed for ${endpointLabel}: ${errMsg}`);
        lastError = error instanceof Error ? error : new Error(errMsg);
      }
    }

    throw new Error(
      `[AdapterManager] All adapters failed for ${endpointLabel}. ${lastError ? lastError.message : ''}`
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
    // GoAPI dinonaktifkan karena berbayar, per keputusan tanggal hari ini.
    // Zapi tidak mendukung endpoint ini. Gunakan local JSON fallback secara otomatis.
    console.warn(`[AdapterManager] GoAPI dinonaktifkan. Menggunakan local JSON fallback untuk konstituen ${indexCode}.`);
    return [];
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
