// ============================================================================
// Asymmetric Score Calculator
// Combines all 4 pillars into final Asymmetric Score.
// Rule: Only real scores contribute. Null pillars reduce confidence weight.
// ============================================================================

import { analyzeFundamentals, type FundamentalMetrics } from './fundamental-analyzer';
import { analyzeTechnicals, type TechnicalMetrics } from './technical-analyzer';
import { analyzeBandarmology, type BandarmologyMetrics } from './bandarmology-analyzer';
import { isOfficialDesStock } from './des-universe';
import { getDb, ensureNarrativeTables } from '../db/connection';
import { getWibDateString } from '../utils/timezone';
import type { NarrativeAge, NarrativeDirection } from '../data-sources/types';

// --- Types ---

export interface FullAnalysisResult {
  code: string;
  name: string;
  date: string;
  currentPrice: number | null;
  changePercent: number | null;

  // Scores (null = module unavailable)
  fundamentalScore: number | null;
  technicalScore: number | null;
  bandarmologyScore: number | null;
  narrativeScore: number | null;
  asymmetricScore: number | null;

  // Status
  modulesAvailable: {
    fundamental: boolean;
    technical: boolean;
    bandarmology: boolean;
    narrative: boolean;
  };
  limitations: string[];
  confidence: 'high' | 'medium' | 'low' | 'insufficient';

  // Asymmetric Details
  targetUpsidePercent: number | null;
  estimatedDownsidePercent: number | null;
  riskRewardRatio: number | null;
  meetsThreshold: boolean;
  thresholdUsed: number;

  // Sub-details (for drill-down)
  fundamental: FundamentalMetrics | null;
  technical: TechnicalMetrics | null;
  bandarmology: BandarmologyMetrics | null;
  narrative: NarrativeSummary | null;

  // Sharia
  shariaStatus: 'COMPLIANT' | 'NON_COMPLIANT' | 'DATA_UNAVAILABLE';

  // Metadata
  explanation: string;
  computedAt: string;
}

export interface NarrativeSummary {
  narrativeStrength: number | null;
  narrativeSummary: string | null;
  narrativeDirection: NarrativeDirection | null;
  narrativeAge: NarrativeAge | null;
  crossSourceConfirmation: number;
  llmModel: string | null;
  llmFailed: boolean;
  analyzedAt: string | null;
}

// --- Main Calculation ---

export function calculateFullAnalysis(
  stockCode: string,
  stockName?: string,
  threshold: number = 3.0
): FullAnalysisResult {
  const today = getWibDateString();
  const db = getDb();

  // --- Run all 4 analysis engines ---
  const fundamental = analyzeFundamentals(stockCode);
  const technical = analyzeTechnicals(stockCode);
  const bandarmology = analyzeBandarmology(stockCode);

  // Narrative: read from DB (already computed by narrative-analyzer)
  ensureNarrativeTables(db);
  const narrativeRow = db.prepare(`
    SELECT * FROM narrative_analysis
    WHERE stock_code = ?
    ORDER BY date DESC LIMIT 1
  `).get(stockCode) as Record<string, unknown> | undefined;

  let narrative: NarrativeSummary | null = null;
  if (narrativeRow) {
    const strength = narrativeRow.narrative_strength as number | null;
    narrative = {
      narrativeStrength: strength,
      narrativeSummary: (narrativeRow.narrative_summary as string) || null,
      narrativeDirection: (narrativeRow.narrative_direction as NarrativeDirection) || null,
      narrativeAge: (narrativeRow.narrative_age as NarrativeAge) || null,
      crossSourceConfirmation: (narrativeRow.cross_source_confirmation as number) || 0,
      llmModel: (narrativeRow.llm_model as string) || null,
      llmFailed: !strength || strength === 0,
      analyzedAt: (narrativeRow.analyzed_at as string) || null,
    };
  }

  // --- Extract scores ---
  const fundamentalScore = fundamental.score?.overall ?? null;
  const technicalScore = technical.score?.overall ?? null;
  const bandarmologyScore = bandarmology.score?.overall ?? null;
  const narrativeScore = narrative?.narrativeStrength !== null
    ? Math.round((narrative?.narrativeStrength ?? 0) * 100)
    : null;

  const modulesAvailable = {
    fundamental: fundamentalScore !== null,
    technical: technicalScore !== null,
    bandarmology: bandarmologyScore !== null,
    narrative: narrativeScore !== null && !narrative?.llmFailed,
  };

  const availableCount = Object.values(modulesAvailable).filter(Boolean).length;
  const limitations: string[] = [];

  if (!modulesAvailable.fundamental) {
    limitations.push('Modul Fundamental tidak tersedia — data laporan keuangan belum ada');
  }
  if (!modulesAvailable.technical) {
    limitations.push(`Modul Teknikal tidak tersedia — data OHLCV tidak cukup (${technical.dataPoints} hari)`);
  }
  if (!modulesAvailable.bandarmology) {
    limitations.push('Modul Bandarmologi tidak tersedia — data foreign flow belum di-ingest');
  }
  if (!modulesAvailable.narrative) {
    if (narrative?.llmFailed) {
      limitations.push('Modul Narasi tidak tersedia — analisis LLM gagal (cek OPENROUTER_API_KEY)');
    } else {
      limitations.push('Modul Narasi tidak tersedia — belum ada analisis narasi untuk saham ini');
    }
  }

  if (technical.currentPrice !== null && technical.currentPrice <= 1) {
    limitations.push('Harga saham di bawah batas wajar (Rp 1) — saham disuspensi/delisted');
  }

  // --- Confidence ---
  let confidence: 'high' | 'medium' | 'low' | 'insufficient';
  if (availableCount >= 3) confidence = 'high';
  else if (availableCount >= 2) confidence = 'medium';
  else if (availableCount >= 1) confidence = 'low';
  else confidence = 'insufficient';

  // --- Calculate Asymmetric Score ---
  let asymmetricScore: number | null = null;
  let targetUpsidePercent: number | null = null;
  let estimatedDownsidePercent: number | null = null;
  let riskRewardRatio: number | null = null;

  // Only calculate if at least 2 pillars are available
  if (availableCount >= 2) {
    // Confidence Weight = weighted sum of available scores (normalized)
    const weights = {
      fundamental: 0.30,
      technical: 0.25,
      bandarmology: 0.25,
      narrative: 0.15,
    };
    const baseConfidence = 0.05;

    let confidenceWeight = baseConfidence;
    let totalWeight = baseConfidence;

    if (fundamentalScore !== null) {
      confidenceWeight += (fundamentalScore / 100) * weights.fundamental;
      totalWeight += weights.fundamental;
    }
    if (technicalScore !== null) {
      confidenceWeight += (technicalScore / 100) * weights.technical;
      totalWeight += weights.technical;
    }
    if (bandarmologyScore !== null) {
      confidenceWeight += (bandarmologyScore / 100) * weights.bandarmology;
      totalWeight += weights.bandarmology;
    }
    if (narrativeScore !== null) {
      confidenceWeight += (narrativeScore / 100) * weights.narrative;
      totalWeight += weights.narrative;
    }

    // Normalize confidence weight
    confidenceWeight = confidenceWeight / totalWeight;

    // Liquidity & Penny Stock Penalty Adjustment
    let liquidityMultiplier = 1.0;
    let pricePenalty = 1.0;
    
    const avgVolume20 = technical.indicators.volumeAnalysis?.avgVolume20 || 0;
    const currentPriceVal = technical.currentPrice || 0;
    const avgValue20 = avgVolume20 * currentPriceVal;

    // Penalty 1: If average daily transaction value is below 1 Billion Rupiah (1e9), scale confidence down smoothly
    if (avgValue20 < 1_000_000_000) {
      liquidityMultiplier = 0.3 + 0.7 * (avgValue20 / 1_000_000_000);
      if (avgValue20 === 0) {
        limitations.push('Likuiditas transaksi sangat rendah atau tidak aktif (20-day ADTV = Rp 0)');
      } else {
        limitations.push(`Likuiditas transaksi rendah (20-day ADTV = Rp ${Math.round(avgValue20).toLocaleString('id-ID')})`);
      }
    }

    // Penalty 2: Penny stock penalty (price below Rp 100)
    if (currentPriceVal > 0 && currentPriceVal < 100) {
      pricePenalty = 0.5 + 0.5 * (currentPriceVal / 100);
      limitations.push(`Faktor risiko saham gocap/penny stock aktif (Harga Rp ${currentPriceVal} < Rp 100)`);
    }

    // Apply combined multipliers to confidence weight
    confidenceWeight = confidenceWeight * liquidityMultiplier * pricePenalty;

    // Target Upside & Downside estimation
    // Based on PBV band (if available) or technical levels
    const currentPrice = fundamental.valuation.marketCap.value !== null && technical.currentPrice && technical.currentPrice > 1
      ? technical.currentPrice : null;

    if (currentPrice) {
      // Upside from PBV mean reversion or resistance
      const pbvMeanPrice = fundamental.valuation.pbvBand?.mean && fundamental.incomeStatement.eps.value
        ? fundamental.valuation.pbvBand.mean * (fundamental.balanceSheet.totalEquity.value || 0) / (fundamental.balanceSheet.sharesOutstanding.value || 1)
        : null;
      const resistancePrice = technical.indicators.resistance.value;

      const targets = [pbvMeanPrice, resistancePrice].filter((v): v is number => v !== null && v > currentPrice);
      const targetPrice = targets.length > 0 ? Math.max(...targets) : currentPrice * 1.2; // fallback 20%
      targetUpsidePercent = ((targetPrice - currentPrice) / currentPrice) * 100;

      // Downside from support or ATR
      const supportPrice = technical.indicators.support.value;
      const atrStopLoss = technical.indicators.atr14.value
        ? currentPrice - (technical.indicators.atr14.value * 2) : null;

      const stops = [supportPrice, atrStopLoss].filter((v): v is number => v !== null && v < currentPrice && v > 0);
      const stopPrice = stops.length > 0 ? Math.min(...stops) : currentPrice * 0.9; // fallback 10%
      estimatedDownsidePercent = ((currentPrice - stopPrice) / currentPrice) * 100;

      // Risk:Reward Ratio (raw calculation for technical details)
      if (estimatedDownsidePercent > 0) {
        riskRewardRatio = targetUpsidePercent / estimatedDownsidePercent;
      }

      // Final Asymmetric Score with downside risk floor and 0-10 Hill-curve normalization
      if (riskRewardRatio !== null) {
        const downsideForRatio = Math.max(estimatedDownsidePercent || 0, 5.0);
        const adjustedRatio = targetUpsidePercent / downsideForRatio;
        const rawScore = adjustedRatio * confidenceWeight;
        
        // Hill function: maps [0, infinity) smoothly to [0, 10.0]
        asymmetricScore = Math.round((10 * rawScore / (rawScore + 5)) * 100) / 100;
      }
    }
  }

  const meetsThreshold = asymmetricScore !== null && asymmetricScore >= threshold;

  // --- Get stock name and price ---
  const nameFromProfile = db.prepare(
    'SELECT name FROM company_profiles WHERE stock_code = ?'
  ).get(stockCode) as { name: string } | undefined;

  const nameFromIssi = db.prepare(
    'SELECT stock_name FROM issi_constituents WHERE stock_code = ? AND is_active = 1 LIMIT 1'
  ).get(stockCode) as { stock_name: string } | undefined;

  const resolvedName = stockName || nameFromProfile?.name || nameFromIssi?.stock_name || stockCode;

  const latestPrice = technical.currentPrice;
  const latestDaily = db.prepare(
    'SELECT change_val, previous FROM stock_daily WHERE stock_code = ? ORDER BY date DESC LIMIT 1'
  ).get(stockCode) as { change_val: number; previous: number } | undefined;

  const changePercent = latestDaily && latestDaily.previous > 0
    ? (latestDaily.change_val / latestDaily.previous) * 100
    : null;

  // --- Sharia Status ---
  let shariaStatus: 'COMPLIANT' | 'NON_COMPLIANT' | 'DATA_UNAVAILABLE' = 'DATA_UNAVAILABLE';
  try {
    if (!isOfficialDesStock(stockCode)) {
      shariaStatus = 'NON_COMPLIANT';
    } else {
      const issiRow = db.prepare(
        'SELECT 1 FROM issi_constituents WHERE stock_code = ? AND is_active = 1 LIMIT 1'
      ).get(stockCode);
      shariaStatus = issiRow ? 'COMPLIANT' : 'NON_COMPLIANT';
    }
  } catch {
    // table might not exist
  }

  // --- Explanation ---
  const availableModules = Object.entries(modulesAvailable)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const unavailableModules = Object.entries(modulesAvailable)
    .filter(([, v]) => !v)
    .map(([k]) => k);

  const explanation = availableCount === 0
    ? 'Tidak ada modul analisis yang tersedia. Jalankan ingesti data dan konfigurasi API keys terlebih dahulu.'
    : `Analisis berdasarkan ${availableCount} dari 4 pilar: ${availableModules.join(', ')}. ` +
      (unavailableModules.length > 0
        ? `Modul yang belum tersedia: ${unavailableModules.join(', ')}.`
        : 'Semua modul tersedia.');

  return {
    code: stockCode,
    name: resolvedName,
    date: today,
    currentPrice: latestPrice,
    changePercent: changePercent !== null ? Math.round(changePercent * 100) / 100 : null,

    fundamentalScore,
    technicalScore,
    bandarmologyScore,
    narrativeScore,
    asymmetricScore,

    modulesAvailable,
    limitations,
    confidence,

    targetUpsidePercent: targetUpsidePercent !== null ? Math.round(targetUpsidePercent * 100) / 100 : null,
    estimatedDownsidePercent: estimatedDownsidePercent !== null ? Math.round(estimatedDownsidePercent * 100) / 100 : null,
    riskRewardRatio: riskRewardRatio !== null ? Math.round(riskRewardRatio * 100) / 100 : null,
    meetsThreshold,
    thresholdUsed: threshold,

    fundamental,
    technical,
    bandarmology,
    narrative,

    shariaStatus,
    explanation,
    computedAt: new Date().toISOString(),
  };
}

/**
 * Batch analyze all active ISSI stocks
 */
export function analyzeAllStocks(
  specificCodes?: string[],
  threshold: number = 3.0,
  onProgress?: (completed: number, total: number, current: string) => void
): FullAnalysisResult[] {
  const db = getDb();

  let codes: string[];
  if (specificCodes && specificCodes.length > 0) {
    codes = specificCodes;
  } else {
    const rows = db.prepare(
      'SELECT stock_code FROM issi_constituents WHERE is_active = 1 ORDER BY stock_code'
    ).all() as { stock_code: string }[];
    codes = rows.map(r => r.stock_code);
  }

  if (codes.length === 0) {
    console.warn('[AsymmetricCalc] No stocks to analyze. Run ISSI universe refresh first.');
    return [];
  }

  console.log(`[AsymmetricCalc] Analyzing ${codes.length} stocks...`);
  const results: FullAnalysisResult[] = [];

  for (let i = 0; i < codes.length; i++) {
    const code = codes[i];
    if (onProgress) onProgress(i, codes.length, code);

    try {
      const result = calculateFullAnalysis(code, undefined, threshold);
      results.push(result);
    } catch (error) {
      console.error(`[AsymmetricCalc] ${code}: Failed —`, error instanceof Error ? error.message : error);
    }
  }

  // Sort by asymmetric score (highest first), nulls at bottom
  results.sort((a, b) => {
    if (a.asymmetricScore === null && b.asymmetricScore === null) return 0;
    if (a.asymmetricScore === null) return 1;
    if (b.asymmetricScore === null) return -1;
    return b.asymmetricScore - a.asymmetricScore;
  });

  console.log(`[AsymmetricCalc] Complete. ${results.length} stocks analyzed.`);
  return results;
}
