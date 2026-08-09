// ============================================================================
// Sharia Compliance Validator
// Validates stocks against DSN-MUI criteria before inclusion in analysis
// Two-tier validation: (1) ISSI membership, (2) Financial ratio checks
// ============================================================================

import type { ShariaValidation, ShariaStatus } from '../data-sources/types';
import { isInIssi, getCurrentIssiStocks } from './issi-universe';
import { getDb } from '../db/connection';

// DSN-MUI Financial Thresholds
const MAX_INTEREST_BEARING_DEBT_TO_ASSETS = 0.45; // 45%
const MAX_NON_HALAL_INCOME_RATIO = 0.10; // 10%

/**
 * Validate a single stock's sharia compliance.
 * Returns detailed validation result with status, reasons, and data availability flags.
 */
export function validateShariaCompliance(stockCode: string): ShariaValidation {
  const failureReasons: string[] = [];
  let status: ShariaStatus = 'COMPLIANT';

  // --- Criteria 1: Must be in active ISSI list ---
  const inIssi = isInIssi(stockCode);
  if (!inIssi) {
    failureReasons.push('Saham tidak terdaftar dalam konstituen ISSI aktif');
    status = 'NON_COMPLIANT';
  }

  // --- Criteria 2: Financial ratio checks ---
  const db = getDb();

  // Raw DB row type (snake_case columns from SQLite)
  interface FinancialDataRow {
    interest_bearing_debt: number | null;
    total_assets: number | null;
    non_halal_income: number | null;
    revenue: number | null;
  }

  // Get latest financial data
  const financialData = db.prepare(`
    SELECT * FROM financial_data
    WHERE stock_code = ?
    ORDER BY year DESC, 
      CASE period 
        WHEN 'audit' THEN 4 
        WHEN 'tw3' THEN 3 
        WHEN 'tw2' THEN 2 
        WHEN 'tw1' THEN 1 
      END DESC
    LIMIT 1
  `).get(stockCode) as FinancialDataRow | undefined;

  let debtRatio: number | null = null;
  let debtRatioCompliant: boolean | null = null;
  let nonHalalRatio: number | null = null;
  let nonHalalRatioCompliant: boolean | null = null;

  if (financialData) {
    // Check interest-bearing debt / total assets ≤ 45%
    if (
      financialData.interest_bearing_debt !== null &&
      financialData.interest_bearing_debt !== undefined &&
      financialData.total_assets !== null &&
      financialData.total_assets !== undefined &&
      financialData.total_assets > 0
    ) {
      debtRatio = financialData.interest_bearing_debt / financialData.total_assets;
      debtRatioCompliant = debtRatio <= MAX_INTEREST_BEARING_DEBT_TO_ASSETS;

      if (!debtRatioCompliant) {
        failureReasons.push(
          `Rasio utang berbunga/total aset (${(debtRatio * 100).toFixed(1)}%) melebihi batas 45%`
        );
        status = 'NON_COMPLIANT';
      }
    } else {
      // Data not available for this check
      if (status !== 'NON_COMPLIANT') {
        // Only set to DATA_UNAVAILABLE if not already non-compliant
        // A stock can be non-compliant AND have unavailable data
      }
    }

    // Check non-halal income / total revenue ≤ 10%
    if (
      financialData.non_halal_income !== null &&
      financialData.non_halal_income !== undefined &&
      financialData.revenue !== null &&
      financialData.revenue !== undefined &&
      financialData.revenue > 0
    ) {
      nonHalalRatio = Math.abs(financialData.non_halal_income) / financialData.revenue;
      nonHalalRatioCompliant = nonHalalRatio <= MAX_NON_HALAL_INCOME_RATIO;

      if (!nonHalalRatioCompliant) {
        failureReasons.push(
          `Rasio pendapatan non-halal (${(nonHalalRatio * 100).toFixed(1)}%) melebihi batas 10%`
        );
        status = 'NON_COMPLIANT';
      }
    }
    // Non-halal income is often not separately reported — this is expected
    // Don't flag as DATA_UNAVAILABLE for this alone
  } else {
    // No financial data at all
    if (inIssi) {
      // Stock is in ISSI (which means OJK already validated it), but we can't double-check
      // Keep as COMPLIANT based on ISSI membership, but note the limitation
      failureReasons.push(
        'Data laporan keuangan belum tersedia untuk validasi rasio keuangan. ' +
        'Status syariah berdasarkan keanggotaan ISSI saja.'
      );
    } else {
      status = 'DATA_UNAVAILABLE';
    }
  }

  // Get ISSI period info
  const issiInfo = db.prepare(
    'SELECT issi_period, last_verified FROM issi_constituents WHERE stock_code = ? AND is_active = 1 LIMIT 1'
  ).get(stockCode) as { issi_period: string; last_verified: string } | undefined;

  return {
    code: stockCode,
    status,
    lastVerifiedDate: issiInfo?.last_verified || new Date().toISOString().split('T')[0],
    issiPeriod: issiInfo?.issi_period || 'Tidak tersedia',
    inIssiList: inIssi,
    debtRatio,
    debtRatioCompliant,
    nonHalalRatio,
    nonHalalRatioCompliant,
    failureReasons,
  };
}

/**
 * Batch validate all active ISSI stocks.
 * Returns a map of stock code → validation result.
 */
export function validateAllIssiStocks(): Map<string, ShariaValidation> {
  const stocks = getCurrentIssiStocks();
  const results = new Map<string, ShariaValidation>();

  for (const stock of stocks) {
    results.set(stock.stock_code, validateShariaCompliance(stock.stock_code));
  }

  console.log(`[Sharia] Validated ${results.size} stocks. Compliant: ${
    Array.from(results.values()).filter(v => v.status === 'COMPLIANT').length
  }, Non-compliant: ${
    Array.from(results.values()).filter(v => v.status === 'NON_COMPLIANT').length
  }, Data unavailable: ${
    Array.from(results.values()).filter(v => v.status === 'DATA_UNAVAILABLE').length
  }`);

  return results;
}

/**
 * Get a human-readable sharia status badge text
 */
export function getShariaStatusBadge(status: ShariaStatus): {
  text: string;
  color: 'green' | 'red' | 'gray';
  icon: string;
} {
  switch (status) {
    case 'COMPLIANT':
      return { text: 'Syariah ✓', color: 'green', icon: '☪' };
    case 'NON_COMPLIANT':
      return { text: 'Non-Syariah ✗', color: 'red', icon: '⚠' };
    case 'DATA_UNAVAILABLE':
      return { text: 'Data Belum Tersedia', color: 'gray', icon: '?' };
  }
}
