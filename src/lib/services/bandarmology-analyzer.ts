// ============================================================================
// Bandarmology Analysis Engine
// Analyzes foreign flow, broker patterns, accumulation/distribution.
// Rule: If data unavailable → null + reason. NEVER fake values.
// ============================================================================

import { getDb } from '../db/connection';
import { getWibDateString } from '../utils/timezone';

// --- Types ---

export interface BandarmologyMetrics {
  code: string;
  date: string;
  dataAvailability: {
    hasForeignFlow: boolean;
    foreignFlowDays: number;
    hasBrokerMapping: boolean;
    hasStockDaily: boolean;
    hasBrokerSummary: boolean;
  };

  foreignFlow: {
    netForeign5D: FlowMetric;
    netForeign10D: FlowMetric;
    netForeign20D: FlowMetric;
    foreignBuyAccumulation: FlowMetric;
    foreignSellPressure: FlowMetric;
    trend: 'accumulating' | 'distributing' | 'neutral' | null;
    trendStrength: number | null; // 0-1
  };

  institutionalActivity: {
    note: string;
    available: boolean;
    cr3Buy?: number;
    cr3Sell?: number;
    topBuyers?: string[];
    topSellers?: string[];
  };

  signals: BandarmologySignalItem[];
  score: BandarmologyScoreResult | null;
}

export interface FlowMetric {
  value: number | null;
  formatted: string;
  interpretation?: 'bullish' | 'bearish' | 'neutral';
  unavailableReason?: string;
}

export interface BandarmologySignalItem {
  type: 'foreign_inflow' | 'foreign_outflow' | 'hidden_accumulation' | 'hidden_distribution' | 'volume_anomaly';
  description: string;
  confidence: number; // 0-1
  daysDetected: number;
}

export interface BandarmologyScoreResult {
  overall: number; // 0-100
  foreignFlowScore: number;
  accumulationScore: number;
  anomalyScore: number;
  confidence: 'high' | 'medium' | 'low';
}

// --- DB Types ---

interface ForeignFlowRow {
  date: string;
  stock_code: string;
  close: number;
  volume: number;
  foreign_buy_shares: number;
  foreign_sell_shares: number;
  net_foreign_shares: number;
}

interface StockDailyRow {
  date: string;
  close: number;
  volume: number;
  change_val: number;
}

// --- Main Analysis Function ---

export function analyzeBandarmology(stockCode: string): BandarmologyMetrics {
  const db = getDb();
  const today = getWibDateString();

  // --- Fetch foreign flow data ---
  // Try foreign_flow_daily first, fallback to stock_daily (which has foreign columns)
  let foreignFlowData: ForeignFlowRow[] = [];

  try {
    foreignFlowData = db.prepare(`
      SELECT date, stock_code, close, volume,
             foreign_buy_shares, foreign_sell_shares, net_foreign_shares
      FROM foreign_flow_daily
      WHERE stock_code = ?
      ORDER BY date DESC
      LIMIT 60
    `).all(stockCode) as ForeignFlowRow[];
  } catch {
    // Table might not exist yet
  }

  // Fallback to stock_daily foreign columns if foreign_flow_daily is empty
  if (foreignFlowData.length === 0) {
    try {
      foreignFlowData = db.prepare(`
        SELECT date, stock_code, close, volume,
               foreign_buy_shares, foreign_sell_shares, net_foreign_shares
        FROM stock_daily
        WHERE stock_code = ? AND (foreign_buy_shares > 0 OR foreign_sell_shares > 0)
        ORDER BY date DESC
        LIMIT 60
      `).all(stockCode) as ForeignFlowRow[];
    } catch {
      // columns might not exist
    }
  }

  // Stock daily for price/volume analysis
  const stockDaily = db.prepare(`
    SELECT date, close, volume, change_val FROM stock_daily
    WHERE stock_code = ? AND close > 0
    ORDER BY date DESC
    LIMIT 30
  `).all(stockCode) as StockDailyRow[];

  // --- Fetch broker summary data ---
  const latestBrokerDateRow = db.prepare(`
    SELECT MAX(date) as max_date FROM stock_broker_summary WHERE stock_code = ?
  `).get(stockCode) as { max_date: string | null } | undefined;

  let brokerData: Array<{
    broker_code: string;
    buy_value: number;
    sell_value: number;
    net_value: number;
    buy_volume: number;
    sell_volume: number;
    net_volume: number;
  }> = [];

  if (latestBrokerDateRow?.max_date) {
    brokerData = db.prepare(`
      SELECT broker_code, buy_value, sell_value, net_value, buy_volume, sell_volume, net_volume
      FROM stock_broker_summary
      WHERE stock_code = ? AND date = ?
    `).all(stockCode, latestBrokerDateRow.max_date) as any[];
  }

  // --- Data Availability ---
  const hasForeignFlow = foreignFlowData.length > 0;
  const foreignFlowDays = foreignFlowData.length;
  const hasStockDaily = stockDaily.length > 0;
  const hasBrokerSummary = brokerData.length > 0;

  // Check if broker_mapping table has data
  let hasBrokerMapping = false;
  try {
    const cnt = db.prepare('SELECT COUNT(*) as c FROM broker_mapping').get() as { c: number };
    hasBrokerMapping = cnt.c > 0;
  } catch {
    // table might not exist
  }

  const noFlowReason = 'Data foreign flow belum tersedia — jalankan ingesti data terlebih dahulu';
  const noBrokerReason = 'Data broker summary belum tersedia — jalankan ingesti data terlebih dahulu';

  if (!hasForeignFlow && !hasBrokerSummary) {
    return {
      code: stockCode,
      date: today,
      dataAvailability: { hasForeignFlow, foreignFlowDays, hasBrokerMapping, hasStockDaily, hasBrokerSummary },
      foreignFlow: {
        netForeign5D: flowMetric(null, noFlowReason),
        netForeign10D: flowMetric(null, noFlowReason),
        netForeign20D: flowMetric(null, noFlowReason),
        foreignBuyAccumulation: flowMetric(null, noFlowReason),
        foreignSellPressure: flowMetric(null, noFlowReason),
        trend: null,
        trendStrength: null,
      },
      institutionalActivity: {
        note: noBrokerReason,
        available: false,
      },
      signals: [],
      score: null,
    };
  }

  // --- Calculate Foreign Flow Metrics ---
  const calcNetFlow = (days: number): number | null => {
    if (!hasForeignFlow) return null;
    const slice = foreignFlowData.slice(0, Math.min(days, foreignFlowData.length));
    if (slice.length === 0) return null;
    return slice.reduce((sum, r) => sum + (r.net_foreign_shares || 0), 0);
  };

  const netForeign5D = calcNetFlow(5);
  const netForeign10D = calcNetFlow(10);
  const netForeign20D = calcNetFlow(20);

  // Total buy vs sell accumulation (20 days)
  const slice20 = foreignFlowData.slice(0, Math.min(20, foreignFlowData.length));
  const totalBuy = slice20.reduce((s, r) => s + (r.foreign_buy_shares || 0), 0);
  const totalSell = slice20.reduce((s, r) => s + (r.foreign_sell_shares || 0), 0);

  // Trend detection
  let trend: 'accumulating' | 'distributing' | 'neutral' | null = null;
  let trendStrength: number | null = null;

  if (hasForeignFlow && netForeign5D !== null && netForeign10D !== null && netForeign20D !== null) {
    let consecutivePositive = 0;
    let consecutiveNegative = 0;

    for (const row of foreignFlowData.slice(0, 20)) {
      if ((row.net_foreign_shares || 0) > 0) {
        consecutivePositive++;
        if (consecutiveNegative > 0) break;
      } else if ((row.net_foreign_shares || 0) < 0) {
        consecutiveNegative++;
        if (consecutivePositive > 0) break;
      }
    }

    const positiveDays = slice20.filter(r => (r.net_foreign_shares || 0) > 0).length;
    const negativeDays = slice20.filter(r => (r.net_foreign_shares || 0) < 0).length;

    if (positiveDays >= 14 || (netForeign5D > 0 && netForeign10D > 0 && netForeign20D > 0)) {
      trend = 'accumulating';
      trendStrength = Math.min(1, positiveDays / 20);
    } else if (negativeDays >= 14 || (netForeign5D < 0 && netForeign10D < 0 && netForeign20D < 0)) {
      trend = 'distributing';
      trendStrength = Math.min(1, negativeDays / 20);
    } else {
      trend = 'neutral';
      trendStrength = 0.5;
    }
  }

  // --- Signals ---
  const signals: BandarmologySignalItem[] = [];

  // Foreign Inflow/Outflow Signal
  if (netForeign5D !== null) {
    if (netForeign5D > 0) {
      signals.push({
        type: 'foreign_inflow',
        description: `Net foreign buy ${formatShares(netForeign5D)} saham dalam 5 hari terakhir`,
        confidence: Math.min(1, Math.abs(netForeign5D) / 1e6),
        daysDetected: 5,
      });
    } else if (netForeign5D < 0) {
      signals.push({
        type: 'foreign_outflow',
        description: `Net foreign sell ${formatShares(Math.abs(netForeign5D))} saham dalam 5 hari terakhir`,
        confidence: Math.min(1, Math.abs(netForeign5D) / 1e6),
        daysDetected: 5,
      });
    }
  }

  // Hidden Accumulation: volume up + price flat/down + net foreign buy
  if (hasStockDaily && hasForeignFlow && stockDaily.length >= 5) {
    const recentPrices = stockDaily.slice(0, 5);
    const recentFlow = foreignFlowData.slice(0, 5);

    const avgVolume = stockDaily.length >= 20
      ? stockDaily.slice(0, 20).reduce((s, r) => s + r.volume, 0) / 20
      : stockDaily.reduce((s, r) => s + r.volume, 0) / stockDaily.length;

    const recentAvgVolume = recentPrices.reduce((s, r) => s + r.volume, 0) / recentPrices.length;
    const priceChange = recentPrices.length >= 2
      ? (recentPrices[0].close - recentPrices[recentPrices.length - 1].close) / recentPrices[recentPrices.length - 1].close
      : 0;
    const netFlowRecent = recentFlow.reduce((s, r) => s + (r.net_foreign_shares || 0), 0);

    // Hidden accumulation: volume above avg, price flat/down, net foreign positive
    if (recentAvgVolume > avgVolume * 1.2 && priceChange <= 0.02 && netFlowRecent > 0) {
      signals.push({
        type: 'hidden_accumulation',
        description: `Volume ${(recentAvgVolume / avgVolume).toFixed(1)}x rata-rata, harga stagnan, net foreign buy positif`,
        confidence: Math.min(0.9, (recentAvgVolume / avgVolume - 1) * 0.5),
        daysDetected: 5,
      });
    }

    // Hidden distribution: price up, volume declining, net foreign negative
    if (recentAvgVolume < avgVolume * 0.8 && priceChange > 0.02 && netFlowRecent < 0) {
      signals.push({
        type: 'hidden_distribution',
        description: `Harga naik ${(priceChange * 100).toFixed(1)}% tapi volume rendah dan foreign sell`,
        confidence: Math.min(0.8, Math.abs(priceChange) * 5),
        daysDetected: 5,
      });
    }

    // Volume anomaly
    if (recentAvgVolume > avgVolume * 3) {
      signals.push({
        type: 'volume_anomaly',
        description: `Volume ${(recentAvgVolume / avgVolume).toFixed(1)}x di atas rata-rata — kemungkinan aktivitas tidak biasa`,
        confidence: Math.min(1, (recentAvgVolume / avgVolume - 2) * 0.3),
        daysDetected: 1,
      });
    }
  }

  // --- Calculate Broker Summary & Concentration ---
  let institutionalActivity = {
    note: noBrokerReason,
    available: false,
    cr3Buy: 0,
    cr3Sell: 0,
    topBuyers: [] as string[],
    topSellers: [] as string[],
  };

  if (hasBrokerSummary) {
    const topBuyers = [...brokerData].sort((a, b) => b.buy_value - a.buy_value).slice(0, 3);
    const topSellers = [...brokerData].sort((a, b) => b.sell_value - a.sell_value).slice(0, 3);

    const totalBuyValue = brokerData.reduce((sum, r) => sum + r.buy_value, 0);
    const totalSellValue = brokerData.reduce((sum, r) => sum + r.sell_value, 0);

    const cr3Buy = totalBuyValue > 0 ? (topBuyers.reduce((sum, r) => sum + r.buy_value, 0) / totalBuyValue) : 0;
    const cr3Sell = totalSellValue > 0 ? (topSellers.reduce((sum, r) => sum + r.sell_value, 0) / totalSellValue) : 0;

    // Classify using broker mapping
    const brokerCategories = new Map<string, string>();
    try {
      const mappings = db.prepare('SELECT broker_code, category FROM broker_mapping').all() as { broker_code: string; category: string }[];
      for (const m of mappings) {
        brokerCategories.set(m.broker_code, m.category);
      }
    } catch {}

    let retailNetValue = 0;
    let institutionalNetValue = 0;

    for (const r of brokerData) {
      const cat = brokerCategories.get(r.broker_code) || 'unknown';
      if (cat === 'retail_digital') {
        retailNetValue += r.net_value;
      } else if (cat === 'institution_local' || cat === 'institution_foreign') {
        institutionalNetValue += r.net_value;
      }
    }

    // Bullish signal: retail selling, institutions buying
    if (retailNetValue < -1e6 && institutionalNetValue > 1e6) {
      signals.push({
        type: 'hidden_accumulation',
        description: `Akumulasi broker: Retail net-sell (Rp ${Math.round(Math.abs(retailNetValue)).toLocaleString('id-ID')}), diserap oleh institusi.`,
        confidence: 0.85,
        daysDetected: 1,
      });
    }

    // High buyer concentration signal (accumulation)
    if (cr3Buy - cr3Sell > 0.15) {
      signals.push({
        type: 'hidden_accumulation',
        description: `CR3 Buyers (${(cr3Buy*100).toFixed(0)}%) jauh lebih terkonsentrasi dibanding CR3 Sellers (${(cr3Sell*100).toFixed(0)}%).`,
        confidence: 0.80,
        daysDetected: 1,
      });
    } else if (cr3Sell - cr3Buy > 0.15) {
      signals.push({
        type: 'hidden_distribution',
        description: `CR3 Sellers (${(cr3Sell*100).toFixed(0)}%) jauh lebih terkonsentrasi dibanding CR3 Buyers (${(cr3Buy*100).toFixed(0)}%).`,
        confidence: 0.80,
        daysDetected: 1,
      });
    }

    institutionalActivity = {
      note: `Top 3 Buyers (${topBuyers.map(b => b.broker_code).join(', ')}) vs Top 3 Sellers (${topSellers.map(s => s.broker_code).join(', ')}). CR3 Buy: ${(cr3Buy*100).toFixed(1)}%, CR3 Sell: ${(cr3Sell*100).toFixed(1)}%.`,
      available: true,
      cr3Buy,
      cr3Sell,
      topBuyers: topBuyers.map(b => b.broker_code),
      topSellers: topSellers.map(s => s.broker_code),
    };
  }

  // --- Score Calculation ---
  let scoreResult: BandarmologyScoreResult | null = null;

  // Let's compute a baseline score from either foreign flow or broker concentrations
  let ffScore = 50;
  if (hasForeignFlow && foreignFlowDays >= 5) {
    if (netForeign5D !== null && netForeign5D > 0) ffScore += 15;
    if (netForeign10D !== null && netForeign10D > 0) ffScore += 10;
    if (netForeign20D !== null && netForeign20D > 0) ffScore += 10;
    if (trend === 'accumulating') ffScore += 15;
    else if (trend === 'distributing') ffScore -= 20;
    ffScore = clamp(ffScore);
  }

  // Accumulation Score (40%)
  let accScore = 50;
  const accSignals = signals.filter(s => s.type === 'hidden_accumulation');
  const distSignals = signals.filter(s => s.type === 'hidden_distribution');
  if (accSignals.length > 0) accScore += 25;
  if (distSignals.length > 0) accScore -= 25;

  if (hasForeignFlow && totalBuy > 0 && totalSell > 0) {
    if (totalBuy > totalSell * 1.5) accScore += 15;
    else if (totalSell > totalBuy * 1.5) accScore -= 15;
  }

  if (hasBrokerSummary) {
    if (institutionalActivity.cr3Buy - institutionalActivity.cr3Sell > 0.15) accScore += 15;
    else if (institutionalActivity.cr3Sell - institutionalActivity.cr3Buy > 0.15) accScore -= 15;
  }
  accScore = clamp(accScore);

  // Anomaly Score (20%)
  let anomalyScore = 50;
  const anomalies = signals.filter(s => s.type === 'volume_anomaly');
  if (anomalies.length > 0) anomalyScore += 20;
  anomalyScore = clamp(anomalyScore);

  const overall = Math.round(
    ffScore * 0.40 + accScore * 0.40 + anomalyScore * 0.20
  );

  scoreResult = {
    overall: clamp(overall),
    foreignFlowScore: ffScore,
    accumulationScore: accScore,
    anomalyScore,
    confidence: (foreignFlowDays >= 20 || hasBrokerSummary) ? 'high' : foreignFlowDays >= 10 ? 'medium' : 'low',
  };

  return {
    code: stockCode,
    date: today,
    dataAvailability: { hasForeignFlow, foreignFlowDays, hasBrokerMapping, hasStockDaily, hasBrokerSummary },

    foreignFlow: {
      netForeign5D: flowMetric(netForeign5D, noFlowReason),
      netForeign10D: flowMetric(netForeign10D, noFlowReason),
      netForeign20D: flowMetric(netForeign20D, noFlowReason),
      foreignBuyAccumulation: flowMetric(totalBuy > 0 ? totalBuy : null, noFlowReason),
      foreignSellPressure: flowMetric(totalSell > 0 ? totalSell : null, noFlowReason),
      trend,
      trendStrength,
    },

    institutionalActivity,

    signals,
    score: scoreResult,
  };
}

// --- Helpers ---

function flowMetric(value: number | null, unavailableReason: string): FlowMetric {
  if (value === null) {
    return { value: null, formatted: '—', unavailableReason };
  }
  return {
    value,
    formatted: formatShares(value),
    interpretation: value > 0 ? 'bullish' : value < 0 ? 'bearish' : 'neutral',
  };
}

function formatShares(value: number): string {
  const abs = Math.abs(value);
  const sign = value >= 0 ? '+' : '-';
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${abs}`;
}

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}
