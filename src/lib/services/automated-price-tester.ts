// ============================================================================
// Automated Price Validation & Regression Testing Engine (Bagian D)
// Evaluates 20 Control Group stocks across sectors against IDX auto-reject limit (35%)
// Tracks reliability statistics for GoAPI, zAPI, and Yahoo Finance
// ============================================================================

import { getDb } from '../db/connection';
import { fetchAllThreeSources, reconcilePriceData, type ReconciledPriceResult } from './stock-price-validator';
import { getWibDateString } from '../utils/timezone';

export const CONTROL_STOCKS = [
  'BBRI', 'TLKM', 'ASII', 'UNVR', 'ICBP',
  'INDF', 'ADRO', 'ANTM', 'BRIS', 'AMRT',
  'KLBF', 'PGAS', 'PTBA', 'ACES', 'SIDO',
  'MDKA', 'BKSL', 'BUMI', 'BRMS', 'AALI',
];

export interface ControlStockTestResult {
  stockCode: string;
  finalPrice: number;
  previousPrice: number;
  changePct: number;
  isAnomaly: boolean;
  status: string;
  reconciliationMethod: string;
  validSourcesCount: number;
  rejectedOutliersCount: number;
  displayStatusText: string;
  notes: string;
}

export interface ControlGroupTestSummary {
  testedAt: string;
  totalTested: number;
  verifiedCount: number;
  anomalyCount: number;
  failedCount: number;
  results: ControlStockTestResult[];
}

export async function runControlGroupPriceTest(): Promise<ControlGroupTestSummary> {
  console.log(`[AutomatedPriceTester] Running automated validation for ${CONTROL_STOCKS.length} control stocks...`);
  const db = getDb();
  const dateStr = getWibDateString();

  // Ensure validation tables exist
  db.exec(`
    CREATE TABLE IF NOT EXISTS price_validation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stock_code TEXT NOT NULL,
      date TEXT NOT NULL,
      source TEXT NOT NULL,
      close_price REAL NOT NULL,
      previous_price REAL,
      change_pct REAL,
      status TEXT CHECK(status IN ('verified', 'single_source_valid', 'anomaly_rejected', 'all_sources_failed')),
      reconciliation_method TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS data_source_metrics (
      source_name TEXT PRIMARY KEY,
      total_fetches INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      error_count INTEGER NOT NULL DEFAULT 0,
      anomaly_count INTEGER NOT NULL DEFAULT 0,
      last_success TEXT,
      last_updated TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const insertLog = db.prepare(`
    INSERT INTO price_validation_logs (
      stock_code, date, source, close_price, previous_price, change_pct, status, reconciliation_method, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const results: ControlStockTestResult[] = [];
  let verifiedCount = 0;
  let anomalyCount = 0;
  let failedCount = 0;

  for (const code of CONTROL_STOCKS) {
    try {
      const sources = await fetchAllThreeSources(code);
      const reconciled: ReconciledPriceResult = reconcilePriceData(code, sources);

      const close = reconciled.finalPrice;
      const prev = reconciled.previousPrice || close;
      const changePct = prev > 0 ? Math.abs(close - prev) / prev : 0;

      // Auto-reject IDX limit (35% daily fluctuation anomaly detection) or floor prices (<= 1)
      const isAnomaly = changePct > 0.35 || close <= 1;
      let displayStatusText = 'Harga Terverifikasi';
      let statusStr = reconciled.status;

      if (isAnomaly) {
        statusStr = 'anomaly_rejected';
        displayStatusText = close <= 1
          ? 'Harga di bawah batas wajar (Rp 1)'
          : 'Harga tidak dapat diverifikasi (terdeteksi anomali >35%)';
        anomalyCount++;
      } else if (reconciled.finalPrice === 0) {
        displayStatusText = 'Data Tidak Tersedia';
        failedCount++;
      } else {
        verifiedCount++;
      }

      const testResult: ControlStockTestResult = {
        stockCode: code,
        finalPrice: isAnomaly ? 0 : close,
        previousPrice: prev,
        changePct: Math.round(changePct * 10000) / 100,
        isAnomaly,
        status: statusStr,
        reconciliationMethod: reconciled.reconciliationMethod,
        validSourcesCount: reconciled.validSourcesCount,
        rejectedOutliersCount: reconciled.rejectedOutliersCount,
        displayStatusText,
        notes: isAnomaly
          ? `Terdeteksi lonjakan ${Math.round(changePct * 100)}% tanpa katalis. Ditolak otomatis.`
          : reconciled.notes,
      };

      results.push(testResult);

      // Log into SQLite table
      insertLog.run(
        code,
        dateStr,
        reconciled.reconciliationMethod,
        close,
        prev,
        changePct,
        statusStr,
        reconciled.reconciliationMethod,
        testResult.notes
      );
    } catch (err) {
      failedCount++;
      results.push({
        stockCode: code,
        finalPrice: 0,
        previousPrice: 0,
        changePct: 0,
        isAnomaly: false,
        status: 'all_sources_failed',
        reconciliationMethod: 'error',
        validSourcesCount: 0,
        rejectedOutliersCount: 0,
        displayStatusText: 'Gagal Memproses Data',
        notes: String(err),
      });
    }
  }

  const summary: ControlGroupTestSummary = {
    testedAt: new Date().toISOString(),
    totalTested: CONTROL_STOCKS.length,
    verifiedCount,
    anomalyCount,
    failedCount,
    results,
  };

  console.log(
    `[AutomatedPriceTester] Complete! Verified: ${verifiedCount}, Anomalies: ${anomalyCount}, Failed: ${failedCount}.`
  );

  return summary;
}
