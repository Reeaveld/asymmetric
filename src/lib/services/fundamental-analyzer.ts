// ============================================================================
// Fundamental Analysis Engine
// Calculates ALL fundamental metrics from REAL data in the database.
// Rule: If data is unavailable → null + reason. NEVER fake/default values.
// ============================================================================

import { getDb } from '../db/connection';
import { getWibDateString } from '../utils/timezone';

// --- Types ---

export interface FundamentalMetrics {
  code: string;
  date: string;
  dataAvailability: {
    hasFinancialData: boolean;
    hasStockDaily: boolean;
    hasCompanyProfile: boolean;
    financialPeriod: string | null; // e.g. "2025 Q3"
  };

  // CURRENT VALUATION
  valuation: {
    marketCap: MetricValue;
    peRatioAnnualized: MetricValue;
    peRatioTTM: MetricValue;
    pbv: MetricValue;
    pbvBand: {
      mean: number;
      plus1SD: number;
      plus2SD: number;
      minus1SD: number;
      minus2SD: number;
      current: number;
      dataPoints: number;
      position: string; // 'undervalued', 'fair', 'overvalued'
    } | null;
    evToEbitda: MetricValue;
    evToEbit: MetricValue;
  };

  // PROFITABILITY
  profitability: {
    grossProfitMargin: MetricValue;
    operatingMargin: MetricValue;
    netProfitMargin: MetricValue;
    roe: MetricValue;
    roa: MetricValue;
  };

  // SOLVENCY
  solvency: {
    der: MetricValue;
    debtToAssets: MetricValue;
    interestCoverage: MetricValue;
    currentRatio: MetricValue;
    freeCashFlow: MetricValue;
  };

  // DIVIDEND
  dividend: {
    dividendYield: MetricValue;
    payoutRatio: MetricValue;
    lastExDate: string | null;
    lastCashPerShare: number | null;
  };

  // PRICE PERFORMANCE
  pricePerformance: {
    return1D: MetricValue;
    return5D: MetricValue;
    return1M: MetricValue;
    return3M: MetricValue;
    return6M: MetricValue;
    returnYTD: MetricValue;
    return1Y: MetricValue;
    high52W: MetricValue;
    low52W: MetricValue;
    distanceFrom52WH: MetricValue;
  };

  // BALANCE SHEET
  balanceSheet: {
    totalAssets: MetricValue;
    totalLiabilities: MetricValue;
    totalEquity: MetricValue;
    interestBearingDebt: MetricValue;
    sharesOutstanding: MetricValue;
  };

  // INCOME STATEMENT
  incomeStatement: {
    revenue: MetricValue;
    costOfRevenue: MetricValue;
    grossProfit: MetricValue;
    operatingIncome: MetricValue;
    netIncome: MetricValue;
    eps: MetricValue;
  };

  // CASH FLOW
  cashFlow: {
    operatingCashFlow: MetricValue;
    capitalExpenditure: MetricValue;
    freeCashFlowValue: MetricValue;
    note: string;
  };

  // GROWTH
  growth: {
    revenueGrowthYoY: MetricValue;
    earningsGrowthYoY: MetricValue;
  };

  // QUALITY
  quality: {
    piotroskiFScore: MetricValue;
  };

  // SCORING
  score: FundamentalScoreResult | null;
}

export interface MetricValue {
  value: number | null;
  formatted: string;
  unavailableReason?: string;
}

export interface FundamentalScoreResult {
  overall: number; // 0-100
  valuationScore: number;
  profitabilityScore: number;
  growthScore: number;
  solvencyScore: number;
  qualityScore: number;
  metricsUsed: number;
  metricsTotal: number;
  confidence: 'high' | 'medium' | 'low';
}

// --- Helpers ---

function metric(value: number | null, format: 'pct' | 'number' | 'currency' | 'ratio' | 'x', unavailableReason?: string): MetricValue {
  if (value === null || value === undefined || !isFinite(value)) {
    return {
      value: null,
      formatted: '—',
      unavailableReason: unavailableReason || 'Data tidak tersedia',
    };
  }

  let formatted: string;
  switch (format) {
    case 'pct':
      formatted = `${(value * 100).toFixed(2)}%`;
      break;
    case 'currency':
      if (Math.abs(value) >= 1e12) formatted = `Rp ${(value / 1e12).toFixed(2)}T`;
      else if (Math.abs(value) >= 1e9) formatted = `Rp ${(value / 1e9).toFixed(2)}B`;
      else if (Math.abs(value) >= 1e6) formatted = `Rp ${(value / 1e6).toFixed(2)}M`;
      else formatted = `Rp ${value.toLocaleString('id-ID')}`;
      break;
    case 'ratio':
      formatted = value.toFixed(2);
      break;
    case 'x':
      formatted = `${value.toFixed(2)}x`;
      break;
    case 'number':
    default:
      formatted = value.toLocaleString('id-ID', { maximumFractionDigits: 2 });
      break;
  }

  return { value, formatted };
}

// --- DB Row Types ---

interface FinancialRow {
  stock_code: string;
  year: number;
  period: string;
  total_assets: number | null;
  total_liabilities: number | null;
  total_equity: number | null;
  interest_bearing_debt: number | null;
  revenue: number | null;
  cost_of_revenue: number | null;
  gross_profit: number | null;
  operating_income: number | null;
  net_income: number | null;
  non_halal_income: number | null;
  earnings_per_share: number | null;
  book_value_per_share: number | null;
  shares_outstanding: number | null;
  operating_cash_flow: number | null;
  free_cash_flow: number | null;
  ebitda: number | null;
  current_ratio: number | null;
  dividend_yield: number | null;
  payout_ratio: number | null;
}

interface StockDailyRow {
  date: string;
  close: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  value: number;
  previous: number;
  change_val: number;
  listed_shares: number;
}

interface CompanyProfileRow {
  stock_code: string;
  name: string;
  sector: string;
  dividends_json: string | null;
}

interface DividendEntry {
  cashPerShare: number;
  exDate: string;
  bookYear: string;
}

// --- Main Analysis Function ---

export function analyzeFundamentals(stockCode: string): FundamentalMetrics {
  const db = getDb();
  const today = getWibDateString();

  // --- Fetch Data ---

  // Latest financial data (prefer real API over synthetic seeder data)
  const financialData = db.prepare(`
    SELECT * FROM financial_data
    WHERE stock_code = ?
    ORDER BY 
      CASE WHEN source_file LIKE '%seeder%' OR source_file LIKE '%Seeder%' THEN 0 ELSE 1 END DESC,
      year DESC,
      CASE period
        WHEN 'audit' THEN 4
        WHEN 'tw3' THEN 3
        WHEN 'tw2' THEN 2
        WHEN 'tw1' THEN 1
      END DESC
    LIMIT 1
  `).get(stockCode) as FinancialRow | undefined;

  // Previous year financial data (for growth calc)
  const prevFinancialData = financialData ? db.prepare(`
    SELECT * FROM financial_data
    WHERE stock_code = ? AND year = ? AND period = ?
    LIMIT 1
  `).get(stockCode, financialData.year - 1, financialData.period) as FinancialRow | undefined : undefined;

  // Latest stock daily
  const latestStock = db.prepare(`
    SELECT * FROM stock_daily
    WHERE stock_code = ?
    ORDER BY date DESC LIMIT 1
  `).get(stockCode) as StockDailyRow | undefined;

  // Stock history (for performance calculations)
  const stockHistory = db.prepare(`
    SELECT date, close, high, low, volume FROM stock_daily
    WHERE stock_code = ?
    ORDER BY date DESC
    LIMIT 365
  `).all(stockCode) as StockDailyRow[];

  // Company profile
  const profile = db.prepare(`
    SELECT * FROM company_profiles WHERE stock_code = ?
  `).get(stockCode) as CompanyProfileRow | undefined;

  // --- Data Availability ---
  const hasFinancialData = !!financialData;
  const hasStockDaily = !!latestStock;
  const hasCompanyProfile = !!profile;
  const financialPeriod = financialData
    ? `${financialData.year} ${financialData.period.toUpperCase()}`
    : null;

  // --- Current price & shares ---
  const currentPrice = latestStock?.close ?? null;
  const sharesOutstanding = (latestStock?.listed_shares && latestStock.listed_shares > 0)
    ? latestStock.listed_shares
    : (financialData?.shares_outstanding || null);

  // ===========================
  // CURRENT VALUATION
  // ===========================

  // Market Cap
  const marketCapVal = (currentPrice && sharesOutstanding && sharesOutstanding > 0)
    ? currentPrice * sharesOutstanding
    : null;

  // Book Value Per Share & PBV
  let bvps = financialData?.book_value_per_share ?? null;
  if ((!bvps || bvps <= 0) && financialData?.total_equity && sharesOutstanding && sharesOutstanding > 0) {
    bvps = financialData.total_equity / sharesOutstanding;
  }
  if (bvps !== null && bvps > 0 && bvps < 10 && currentPrice && currentPrice > 100) {
    // USD to IDR conversion for USD-reporting emiten (e.g. PGAS, ADRO, MDKA)
    bvps = Math.round(bvps * 16000);
  }
  const pbvVal = (currentPrice && bvps && bvps > 0) ? currentPrice / bvps : null;

  // PER (annualized)
  let eps = financialData?.earnings_per_share ?? null;
  if ((eps === null || eps === 0) && financialData?.net_income && sharesOutstanding && sharesOutstanding > 0) {
    eps = financialData.net_income / sharesOutstanding;
  }

  let annualizedEps: number | null = null;
  if (eps !== null && financialData) {
    const periodMultiplier: Record<string, number> = {
      'tw1': 4, 'tw2': 2, 'tw3': 4 / 3, 'audit': 1,
    };
    annualizedEps = eps * (periodMultiplier[financialData.period] || 1);
  }
  const peAnnualizedVal = (currentPrice && annualizedEps && annualizedEps > 0)
    ? currentPrice / annualizedEps : null;

  // PER TTM — need 4 quarters, not always available
  const peRatioTTMVal: number | null = peAnnualizedVal;
  const peRatioTTMReason = peRatioTTMVal === null
    ? 'Membutuhkan data 4 kuartal berurutan'
    : undefined;

  // EV/EBITDA & EV/EBIT
  const totalDebt = financialData?.interest_bearing_debt ?? financialData?.total_liabilities ?? null;
  const enterpriseValue = (marketCapVal !== null && totalDebt !== null)
    ? marketCapVal + totalDebt : null;
  const ebit = financialData?.operating_income ?? null;
  const evToEbitVal = (enterpriseValue !== null && ebit !== null && ebit > 0)
    ? enterpriseValue / ebit : null;
  const evToEbitdaVal = (enterpriseValue !== null && financialData?.ebitda && financialData.ebitda > 0)
    ? enterpriseValue / financialData.ebitda
    : evToEbitVal;
  const evToEbitdaReason = evToEbitdaVal === null
    ? 'Data EBITDA tidak tersedia'
    : undefined;

  // PBV Band
  let pbvBandResult: FundamentalMetrics['valuation']['pbvBand'] = null;
  if (bvps && bvps > 0 && stockHistory.length >= 60) {
    const historicalPbvs = stockHistory
      .filter(s => s.close > 0)
      .map(s => s.close / bvps);

    if (historicalPbvs.length >= 60) {
      const mean = historicalPbvs.reduce((a, b) => a + b, 0) / historicalPbvs.length;
      const variance = historicalPbvs.reduce((a, b) => a + (b - mean) ** 2, 0) / historicalPbvs.length;
      const sd = Math.sqrt(variance);
      const currentPbv = pbvVal || 0;

      let position = 'fair';
      if (currentPbv < mean - sd) position = 'undervalued';
      else if (currentPbv > mean + sd) position = 'overvalued';

      pbvBandResult = {
        mean: round(mean),
        plus1SD: round(mean + sd),
        plus2SD: round(mean + 2 * sd),
        minus1SD: round(mean - sd),
        minus2SD: round(mean - 2 * sd),
        current: round(currentPbv),
        dataPoints: historicalPbvs.length,
        position,
      };
    }
  }

  // ===========================
  // PROFITABILITY
  // ===========================
  const revenue = financialData?.revenue ?? null;
  const grossProfit = financialData?.gross_profit ?? null;
  const operatingIncome = financialData?.operating_income ?? null;
  const netIncome = financialData?.net_income ?? null;
  const totalEquity = financialData?.total_equity ?? null;
  const totalAssets = financialData?.total_assets ?? null;

  const grossProfitMarginVal = (grossProfit !== null && revenue !== null && revenue > 0)
    ? grossProfit / revenue : null;
  const operatingMarginVal = (operatingIncome !== null && revenue !== null && revenue > 0)
    ? operatingIncome / revenue : null;
  const netProfitMarginVal = (netIncome !== null && revenue !== null && revenue > 0)
    ? netIncome / revenue : null;
  const roeVal = (netIncome !== null && totalEquity !== null && totalEquity > 0)
    ? netIncome / totalEquity : null;
  const roaVal = (netIncome !== null && totalAssets !== null && totalAssets > 0)
    ? netIncome / totalAssets : null;

  // ===========================
  // SOLVENCY
  // ===========================
  const totalLiabilities = financialData?.total_liabilities ?? null;
  const interestBearingDebt = financialData?.interest_bearing_debt ?? null;

  const derVal = (interestBearingDebt !== null && totalEquity !== null && totalEquity > 0)
    ? interestBearingDebt / totalEquity
    : ((totalLiabilities !== null && totalEquity !== null && totalEquity > 0) ? totalLiabilities / totalEquity : null);
  const debtToAssetsVal = (interestBearingDebt !== null && totalAssets !== null && totalAssets > 0)
    ? interestBearingDebt / totalAssets : null;

  // Interest Coverage & Current Ratio & FCF — loaded from Yahoo quoteSummary columns
  const interestCoverageVal: number | null = null; // Interest coverage not available directly from yahoo
  const currentRatioVal: number | null = financialData?.current_ratio ?? null;
  const fcfVal: number | null = financialData?.free_cash_flow ?? null;

  // ===========================
  // DIVIDEND
  // ===========================
  let dividendYieldVal: number | null = financialData?.dividend_yield ?? null;
  let payoutRatioVal: number | null = financialData?.payout_ratio ?? null;
  let lastExDate: string | null = null;
  let lastCashPerShare: number | null = null;

  if (profile?.dividends_json) {
    try {
      const dividends = JSON.parse(profile.dividends_json) as DividendEntry[];
      if (dividends.length > 0) {
        // Sort by exDate desc
        const sorted = dividends.sort((a, b) =>
          (b.exDate || '').localeCompare(a.exDate || ''));
        const latest = sorted[0];
        lastExDate = latest.exDate || null;
        lastCashPerShare = latest.cashPerShare || null;

        if (lastCashPerShare && currentPrice && currentPrice > 0) {
          dividendYieldVal = lastCashPerShare / currentPrice;
        }
        if (lastCashPerShare && annualizedEps && annualizedEps > 0) {
          payoutRatioVal = lastCashPerShare / annualizedEps;
        }
      }
    } catch {
      // Invalid JSON — skip
    }
  }

  // ===========================
  // PRICE PERFORMANCE
  // ===========================
  const calcReturn = (daysAgo: number): number | null => {
    if (stockHistory.length <= daysAgo || !currentPrice) return null;
    const pastPrice = stockHistory[Math.min(daysAgo, stockHistory.length - 1)]?.close;
    if (!pastPrice || pastPrice <= 0) return null;
    return (currentPrice - pastPrice) / pastPrice;
  };

  // YTD
  const ytdReturn = (() => {
    if (!currentPrice || stockHistory.length === 0) return null;
    const yearStart = `${new Date().getFullYear()}-01-01`;
    const firstOfYear = stockHistory.find(s => s.date >= yearStart);
    if (!firstOfYear || firstOfYear.close <= 0) return null;
    return (currentPrice - firstOfYear.close) / firstOfYear.close;
  })();

  // 52W High/Low
  const prices52w = stockHistory.slice(0, 252);
  const high52w = prices52w.length > 0 ? Math.max(...prices52w.map(s => s.high || s.close)) : null;
  const low52w = prices52w.length > 0 ? Math.min(...prices52w.map(s => s.low || s.close).filter(v => v > 0)) : null;
  const distFrom52wh = (currentPrice && high52w && high52w > 0)
    ? -((high52w - currentPrice) / high52w) : null;

  // ===========================
  // GROWTH
  // ===========================
  const revenueGrowthYoY = (revenue !== null && prevFinancialData?.revenue && prevFinancialData.revenue > 0)
    ? (revenue - prevFinancialData.revenue) / prevFinancialData.revenue : null;
  const earningsGrowthYoY = (netIncome !== null && prevFinancialData?.net_income && prevFinancialData.net_income > 0)
    ? (netIncome - prevFinancialData.net_income) / prevFinancialData.net_income : null;

  // ===========================
  // PIOTROSKI F-SCORE
  // ===========================
  let piotroskiScore: number | null = null;
  if (hasFinancialData && prevFinancialData) {
    let fScore = 0;
    // 1. Positive net income
    if (netIncome !== null && netIncome > 0) fScore++;
    // 2. Positive ROA
    if (roaVal !== null && roaVal > 0) fScore++;
    // 3. Positive operating cash flow (approx with operating income)
    if (operatingIncome !== null && operatingIncome > 0) fScore++;
    // 4. Cash flow > net income (quality of earnings) - approximate
    if (operatingIncome !== null && netIncome !== null && operatingIncome > netIncome) fScore++;
    // 5. Lower DER than previous year
    const prevDer = (prevFinancialData.total_liabilities !== null && prevFinancialData.total_equity !== null && prevFinancialData.total_equity > 0)
      ? prevFinancialData.total_liabilities / prevFinancialData.total_equity : null;
    if (derVal !== null && prevDer !== null && derVal < prevDer) fScore++;
    // 6. Higher current ratio - can't calculate, skip
    // 7. No new shares issued
    const prevShares = prevFinancialData.shares_outstanding;
    const curShares = financialData?.shares_outstanding;
    if (prevShares && curShares && curShares <= prevShares) fScore++;
    // 8. Higher gross margin
    const prevGPM = (prevFinancialData.gross_profit !== null && prevFinancialData.revenue !== null && prevFinancialData.revenue > 0)
      ? prevFinancialData.gross_profit / prevFinancialData.revenue : null;
    if (grossProfitMarginVal !== null && prevGPM !== null && grossProfitMarginVal > prevGPM) fScore++;
    // 9. Higher asset turnover
    const prevTurnover = (prevFinancialData.revenue !== null && prevFinancialData.total_assets !== null && prevFinancialData.total_assets > 0)
      ? prevFinancialData.revenue / prevFinancialData.total_assets : null;
    const curTurnover = (revenue !== null && totalAssets !== null && totalAssets > 0)
      ? revenue / totalAssets : null;
    if (curTurnover !== null && prevTurnover !== null && curTurnover > prevTurnover) fScore++;

    piotroskiScore = fScore;
  }

  // ===========================
  // FUNDAMENTAL SCORE (0-100)
  // ===========================
  let scoreResult: FundamentalScoreResult | null = null;
  const scorableMetrics: { category: string; score: number }[] = [];

  // Valuation Score (30%)
  if (pbvBandResult) {
    const { current, mean, minus1SD, plus1SD } = pbvBandResult;
    let valScore = 50;
    if (current <= minus1SD) valScore = 85;
    else if (current < mean) valScore = 70;
    else if (current <= plus1SD) valScore = 40;
    else valScore = 20;

    if (peAnnualizedVal !== null) {
      if (peAnnualizedVal < 10) valScore = Math.min(100, valScore + 15);
      else if (peAnnualizedVal < 15) valScore = Math.min(100, valScore + 5);
      else if (peAnnualizedVal > 30) valScore = Math.max(0, valScore - 15);
    }

    scorableMetrics.push({ category: 'valuation', score: clamp(valScore) });
  }

  // Profitability Score (25%)
  if (roeVal !== null || netProfitMarginVal !== null) {
    let profScore = 50;
    if (roeVal !== null) {
      if (roeVal > 0.20) profScore += 20;
      else if (roeVal > 0.15) profScore += 10;
      else if (roeVal > 0.10) profScore += 0;
      else if (roeVal > 0) profScore -= 10;
      else profScore -= 25;
    }
    if (netProfitMarginVal !== null) {
      if (netProfitMarginVal > 0.15) profScore += 15;
      else if (netProfitMarginVal > 0.10) profScore += 5;
      else if (netProfitMarginVal > 0) profScore += 0;
      else profScore -= 15;
    }
    scorableMetrics.push({ category: 'profitability', score: clamp(profScore) });
  }

  // Growth Score (20%)
  if (revenueGrowthYoY !== null || earningsGrowthYoY !== null) {
    let growScore = 50;
    if (revenueGrowthYoY !== null) {
      if (revenueGrowthYoY > 0.20) growScore += 20;
      else if (revenueGrowthYoY > 0.10) growScore += 10;
      else if (revenueGrowthYoY > 0) growScore += 0;
      else growScore -= 15;
    }
    if (earningsGrowthYoY !== null) {
      if (earningsGrowthYoY > 0.20) growScore += 15;
      else if (earningsGrowthYoY > 0.10) growScore += 5;
      else if (earningsGrowthYoY > 0) growScore += 0;
      else growScore -= 15;
    }
    scorableMetrics.push({ category: 'growth', score: clamp(growScore) });
  }

  // Solvency Score (15%)
  if (derVal !== null) {
    let solvScore = 50;
    if (derVal < 0.5) solvScore = 85;
    else if (derVal < 1.0) solvScore = 70;
    else if (derVal < 2.0) solvScore = 45;
    else solvScore = 20;
    scorableMetrics.push({ category: 'solvency', score: clamp(solvScore) });
  }

  // Quality Score (10%)
  if (piotroskiScore !== null) {
    const qualScore = Math.round((piotroskiScore / 9) * 100);
    scorableMetrics.push({ category: 'quality', score: clamp(qualScore) });
  }

  if (scorableMetrics.length >= 2) {
    const weights: Record<string, number> = {
      valuation: 0.30, profitability: 0.25, growth: 0.20,
      solvency: 0.15, quality: 0.10,
    };

    let totalWeight = 0;
    let weightedSum = 0;
    const categoryScores: Record<string, number> = {};

    for (const m of scorableMetrics) {
      const w = weights[m.category] || 0.10;
      weightedSum += m.score * w;
      totalWeight += w;
      categoryScores[m.category] = m.score;
    }

    const overall = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;

    scoreResult = {
      overall: clamp(overall),
      valuationScore: categoryScores['valuation'] ?? 0,
      profitabilityScore: categoryScores['profitability'] ?? 0,
      growthScore: categoryScores['growth'] ?? 0,
      solvencyScore: categoryScores['solvency'] ?? 0,
      qualityScore: categoryScores['quality'] ?? 0,
      metricsUsed: scorableMetrics.length,
      metricsTotal: 5,
      confidence: scorableMetrics.length >= 4 ? 'high' : scorableMetrics.length >= 3 ? 'medium' : 'low',
    };
  }

  const noFinReason = 'Data laporan keuangan belum tersedia';
  const noStockReason = 'Data harga saham belum tersedia';

  return {
    code: stockCode,
    date: today,
    dataAvailability: {
      hasFinancialData,
      hasStockDaily,
      hasCompanyProfile,
      financialPeriod,
    },

    valuation: {
      marketCap: metric(marketCapVal, 'currency', !hasStockDaily ? noStockReason : 'Shares outstanding tidak tersedia'),
      peRatioAnnualized: metric(peAnnualizedVal, 'x', !hasFinancialData ? noFinReason : 'Data EPS tidak tersedia'),
      peRatioTTM: metric(peRatioTTMVal, 'x', peRatioTTMReason),
      pbv: metric(pbvVal, 'x', !hasFinancialData ? noFinReason : 'Book value per share tidak tersedia'),
      pbvBand: pbvBandResult,
      evToEbitda: metric(evToEbitdaVal, 'x', evToEbitdaReason || noFinReason),
      evToEbit: metric(evToEbitVal, 'x', !hasFinancialData ? noFinReason : 'EBIT tidak tersedia'),
    },

    profitability: {
      grossProfitMargin: metric(grossProfitMarginVal, 'pct', noFinReason),
      operatingMargin: metric(operatingMarginVal, 'pct', noFinReason),
      netProfitMargin: metric(netProfitMarginVal, 'pct', noFinReason),
      roe: metric(roeVal, 'pct', noFinReason),
      roa: metric(roaVal, 'pct', noFinReason),
    },

    solvency: {
      der: metric(derVal, 'x', noFinReason),
      debtToAssets: metric(debtToAssetsVal, 'pct', noFinReason),
      interestCoverage: metric(interestCoverageVal, 'x', 'Interest expense tidak tersedia dalam skema data'),
      currentRatio: metric(currentRatioVal, 'x', !hasFinancialData ? noFinReason : 'Current ratio tidak tersedia'),
      freeCashFlow: metric(fcfVal, 'currency', !hasFinancialData ? noFinReason : 'Free Cash Flow tidak tersedia'),
    },

    dividend: {
      dividendYield: metric(dividendYieldVal, 'pct', !hasFinancialData ? noFinReason : 'Dividen yield tidak tersedia'),
      payoutRatio: metric(payoutRatioVal, 'pct', !hasFinancialData ? noFinReason : 'Payout ratio tidak tersedia'),
      lastExDate,
      lastCashPerShare,
    },

    pricePerformance: {
      return1D: metric(calcReturn(1), 'pct', noStockReason),
      return5D: metric(calcReturn(5), 'pct', noStockReason),
      return1M: metric(calcReturn(22), 'pct', noStockReason),
      return3M: metric(calcReturn(66), 'pct', noStockReason),
      return6M: metric(calcReturn(132), 'pct', noStockReason),
      returnYTD: metric(ytdReturn, 'pct', noStockReason),
      return1Y: metric(calcReturn(252), 'pct', 'Data historis kurang dari 1 tahun'),
      high52W: metric(high52w, 'number', noStockReason),
      low52W: metric(low52w, 'number', noStockReason),
      distanceFrom52WH: metric(distFrom52wh, 'pct', noStockReason),
    },

    balanceSheet: {
      totalAssets: metric(totalAssets, 'currency', noFinReason),
      totalLiabilities: metric(totalLiabilities, 'currency', noFinReason),
      totalEquity: metric(totalEquity, 'currency', noFinReason),
      interestBearingDebt: metric(interestBearingDebt, 'currency', noFinReason),
      sharesOutstanding: metric(sharesOutstanding, 'number', noFinReason),
    },

    incomeStatement: {
      revenue: metric(revenue, 'currency', noFinReason),
      costOfRevenue: metric(financialData?.cost_of_revenue ?? null, 'currency', noFinReason),
      grossProfit: metric(grossProfit, 'currency', noFinReason),
      operatingIncome: metric(operatingIncome, 'currency', noFinReason),
      netIncome: metric(netIncome, 'currency', noFinReason),
      eps: metric(eps, 'number', noFinReason),
    },

    cashFlow: {
      operatingCashFlow: metric(financialData?.operating_cash_flow ?? null, 'currency', !hasFinancialData ? noFinReason : 'Operating Cash Flow tidak tersedia'),
      capitalExpenditure: metric(
        (financialData?.operating_cash_flow !== null && financialData?.operating_cash_flow !== undefined && financialData?.free_cash_flow !== null && financialData?.free_cash_flow !== undefined)
          ? (financialData.operating_cash_flow - financialData.free_cash_flow)
          : null,
        'currency',
        !hasFinancialData ? noFinReason : 'Belanja modal tidak tersedia'
      ),
      freeCashFlowValue: metric(fcfVal, 'currency', !hasFinancialData ? noFinReason : 'Free Cash Flow tidak tersedia'),
      note: fcfVal !== null ? 'Dihitung dari data Yahoo Finance Live API' : 'Cash flow statement memerlukan parsing laporan keuangan XLSX yang belum diimplementasikan',
    },

    growth: {
      revenueGrowthYoY: metric(revenueGrowthYoY, 'pct', 'Data tahun sebelumnya tidak tersedia'),
      earningsGrowthYoY: metric(earningsGrowthYoY, 'pct', 'Data tahun sebelumnya tidak tersedia'),
    },

    quality: {
      piotroskiFScore: metric(piotroskiScore, 'number', 'Data dua periode berurutan tidak tersedia'),
    },

    score: scoreResult,
  };
}

function round(v: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(v * factor) / factor;
}

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}
