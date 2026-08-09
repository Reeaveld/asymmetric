// ============================================================================
// ISSI Universe Service
// Manages the list of ISSI (Indeks Saham Syariah Indonesia) constituents
// Sources: GoAPI /index/ISSI/items → local JSON fallback
// Updated 2x/year (Mei & November) by OJK/BEI
// ============================================================================

import { getAdapterManager } from '../data-sources/adapter-manager';
import { getDb, upsertIssiConstituent, getActiveIssiStocks } from '../db/connection';
import type { IndexConstituent } from '../data-sources/types';
import fs from 'fs';
import path from 'path';

const FALLBACK_JSON_PATH = path.resolve(process.cwd(), 'data/issi-constituents.json');

interface IssiConstituentRecord {
  stock_code: string;
  stock_name: string;
  source: string;
}

import { isOfficialDesStock, syncDesUniverseToDb } from './des-universe';

/**
 * Refresh the ISSI constituent list using official DES 2026 ground truth (OJK KEP-21/D.04/2026).
 * Strictly filters out non-DES stocks (including AMMN, AFPI).
 */
export async function refreshIssiUniverse(): Promise<{
  count: number;
  source: string;
  period: string;
}> {
  const syncRes = syncDesUniverseToDb();
  return {
    count: syncRes.totalActive,
    source: 'OJK KEP-21/D.04/2026',
    period: 'Desember I 2026',
  };
}

/**
 * Get the current active ISSI stock list from database.
 * Does NOT call any API — returns cached data.
 */
export function getCurrentIssiStocks(): IssiConstituentRecord[] {
  const db = getDb();
  return getActiveIssiStocks(db)
    .filter(row => isOfficialDesStock(row.stock_code))
    .map(row => ({
      stock_code: row.stock_code,
      stock_name: row.stock_name,
      source: 'database',
    }));
}

/**
 * Check if a stock code is in the active ISSI list (strict DES 2026 match)
 */
export function isInIssi(stockCode: string): boolean {
  if (!isOfficialDesStock(stockCode)) return false;
  const db = getDb();
  const row = db.prepare(
    'SELECT 1 FROM issi_constituents WHERE stock_code = ? AND is_active = 1 LIMIT 1'
  ).get(stockCode);
  return !!row;
}

/**
 * Get the current ISSI period label (e.g., "Mei 2026" or "November 2025")
 */
function getIssiPeriod(date: Date): string {
  const month = date.getMonth() + 1; // 0-indexed
  const year = date.getFullYear();

  // ISSI is updated in May and November each year
  // If we're between May and October, use "Mei YYYY"
  // If we're between November and April, use "November YYYY" or "November (YYYY-1)"
  if (month >= 5 && month <= 10) {
    return `Mei ${year}`;
  } else if (month >= 11) {
    return `November ${year}`;
  } else {
    // Jan-Apr: still using last November's list
    return `November ${year - 1}`;
  }
}

/**
 * Load ISSI constituents from local JSON file
 */
function loadLocalFallback(): IndexConstituent[] {
  if (!fs.existsSync(FALLBACK_JSON_PATH)) {
    return [];
  }

  const raw = fs.readFileSync(FALLBACK_JSON_PATH, 'utf-8');
  const data = JSON.parse(raw);

  if (Array.isArray(data)) {
    return data.map((item: Record<string, string>) => ({
      stockCode: item.stockCode || item.stock_code || item.code || '',
      stockName: item.stockName || item.stock_name || item.name || '',
      indexCode: 'ISSI',
      lastUpdated: item.lastUpdated || new Date().toISOString(),
    })).filter((c: IndexConstituent) => c.stockCode);
  }

  return [];
}

/**
 * Save ISSI constituents to local JSON as backup
 */
function saveToLocalFallback(constituents: IndexConstituent[]): void {
  const dir = path.dirname(FALLBACK_JSON_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const data = constituents.map(c => ({
    stockCode: c.stockCode,
    stockName: c.stockName,
    indexCode: c.indexCode,
    lastUpdated: c.lastUpdated,
  }));

  fs.writeFileSync(FALLBACK_JSON_PATH, JSON.stringify(data, null, 2), 'utf-8');
  console.log(`[ISSI] Saved ${data.length} constituents to local fallback: ${FALLBACK_JSON_PATH}`);
}
