// ============================================================================
// Technical Analysis Engine
// Calculates ALL technical indicators from REAL OHLCV data in stock_daily.
// Rule: If data insufficient → null + reason. NEVER fake values.
// ============================================================================

import { getDb } from '../db/connection';
import { getWibDateString } from '../utils/timezone';

// --- Types ---

export interface TechnicalMetrics {
  code: string;
  date: string;
  currentPrice: number | null;
  dataPoints: number;
  minimumRequired: number;

  indicators: {
    sma20: IndicatorValue;
    sma50: IndicatorValue;
    sma200: IndicatorValue;
    ema12: IndicatorValue;
    ema26: IndicatorValue;
    macd: MACDValue | null;
    rsi14: IndicatorValue;
    bollingerBands: BollingerValue | null;
    stochastic: StochasticValue | null;
    atr14: IndicatorValue;
    obv: IndicatorValue;
    volumeAnalysis: VolumeAnalysisValue | null;
    support: IndicatorValue;
    resistance: IndicatorValue;
  };

  signals: TechnicalSignalItem[];
  score: TechnicalScoreResult | null;
}

export interface IndicatorValue {
  value: number | null;
  formatted: string;
  interpretation?: 'bullish' | 'bearish' | 'neutral';
  unavailableReason?: string;
}

export interface MACDValue {
  macdLine: number;
  signalLine: number;
  histogram: number;
  interpretation: 'bullish' | 'bearish' | 'neutral';
}

export interface BollingerValue {
  upper: number;
  middle: number;
  lower: number;
  percentB: number;
  bandwidth: number;
  interpretation: 'bullish' | 'bearish' | 'neutral';
}

export interface StochasticValue {
  k: number;
  d: number;
  interpretation: 'bullish' | 'bearish' | 'neutral';
}

export interface VolumeAnalysisValue {
  currentVolume: number;
  avgVolume20: number;
  volumeRatio: number;
  interpretation: 'bullish' | 'bearish' | 'neutral';
}

export interface TechnicalSignalItem {
  name: string;
  value: string;
  interpretation: 'bullish' | 'bearish' | 'neutral';
  weight: number;
}

export interface TechnicalScoreResult {
  overall: number; // 0-100
  trendScore: number;
  momentumScore: number;
  volatilityScore: number;
  volumeScore: number;
  signalSummary: string;
  confidence: 'high' | 'medium' | 'low';
}

// --- DB Types ---

interface OHLCVRow {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// --- Math Helpers ---

function calcSMA(data: number[], period: number): number | null {
  if (data.length < period) return null;
  const slice = data.slice(0, period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function calcEMA(data: number[], period: number): number | null {
  if (data.length < period) return null;
  // data is ordered newest first, reverse for calculation
  const reversed = [...data].reverse();
  const k = 2 / (period + 1);
  let ema = reversed.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < reversed.length; i++) {
    ema = reversed[i] * k + ema * (1 - k);
  }
  return ema;
}

function calcRSI(closes: number[], period: number = 14): number | null {
  if (closes.length < period + 1) return null;
  // closes is newest first, reverse
  const reversed = [...closes].reverse();
  let gains = 0, losses = 0;

  for (let i = 1; i <= period; i++) {
    const change = reversed[i] - reversed[i - 1];
    if (change > 0) gains += change;
    else losses += Math.abs(change);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = period + 1; i < reversed.length; i++) {
    const change = reversed[i] - reversed[i - 1];
    avgGain = (avgGain * (period - 1) + (change > 0 ? change : 0)) / period;
    avgLoss = (avgLoss * (period - 1) + (change < 0 ? Math.abs(change) : 0)) / period;
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

function calcATR(data: OHLCVRow[], period: number = 14): number | null {
  if (data.length < period + 1) return null;
  const reversed = [...data].reverse();
  const trs: number[] = [];

  for (let i = 1; i < reversed.length; i++) {
    const high = reversed[i].high;
    const low = reversed[i].low;
    const prevClose = reversed[i - 1].close;
    const tr = Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
    trs.push(tr);
  }

  if (trs.length < period) return null;
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
  }
  return atr;
}

function calcStochastic(data: OHLCVRow[], kPeriod: number = 14, dPeriod: number = 3): StochasticValue | null {
  if (data.length < kPeriod + dPeriod) return null;
  const reversed = [...data].reverse();
  const kValues: number[] = [];

  for (let i = kPeriod - 1; i < reversed.length; i++) {
    const slice = reversed.slice(i - kPeriod + 1, i + 1);
    const highest = Math.max(...slice.map(s => s.high));
    const lowest = Math.min(...slice.map(s => s.low));
    if (highest === lowest) {
      kValues.push(50);
    } else {
      kValues.push(((reversed[i].close - lowest) / (highest - lowest)) * 100);
    }
  }

  if (kValues.length < dPeriod) return null;
  const k = kValues[kValues.length - 1];
  const d = kValues.slice(-dPeriod).reduce((a, b) => a + b, 0) / dPeriod;

  let interp: 'bullish' | 'bearish' | 'neutral' = 'neutral';
  if (k < 20 && d < 20) interp = 'bullish'; // oversold
  else if (k > 80 && d > 80) interp = 'bearish'; // overbought
  else if (k > d) interp = 'bullish';
  else if (k < d) interp = 'bearish';

  return { k: Math.round(k * 100) / 100, d: Math.round(d * 100) / 100, interpretation: interp };
}

// --- Main Analysis Function ---

export function analyzeTechnicals(stockCode: string): TechnicalMetrics {
  const db = getDb();
  const today = getWibDateString();
  const MINIMUM_DATA_POINTS = 50; // Minimum for meaningful analysis

  // Fetch OHLCV data, newest first
  const rawData = db.prepare(`
    SELECT date, open, high, low, close, volume FROM stock_daily
    WHERE stock_code = ? AND close > 0
    ORDER BY date DESC
    LIMIT 300
  `).all(stockCode) as OHLCVRow[];

  const dataPoints = rawData.length;
  const currentPrice = rawData.length > 0 ? rawData[0].close : null;
  const closes = rawData.map(r => r.close);
  const volumes = rawData.map(r => r.volume);

  const insufficientReason = `Data historis belum cukup (tersedia ${dataPoints} dari ${MINIMUM_DATA_POINTS} hari yang dibutuhkan)`;

  if (dataPoints < MINIMUM_DATA_POINTS) {
    return {
      code: stockCode,
      date: today,
      currentPrice,
      dataPoints,
      minimumRequired: MINIMUM_DATA_POINTS,
      indicators: emptyIndicators(insufficientReason),
      signals: [],
      score: null,
    };
  }

  // --- Calculate Indicators ---

  const sma20 = calcSMA(closes, 20);
  const sma50 = calcSMA(closes, 50);
  const sma200 = calcSMA(closes, 200);
  const ema12 = calcEMA(closes, 12);
  const ema26 = calcEMA(closes, 26);
  const rsi14 = calcRSI(closes, 14);
  const atr14 = calcATR(rawData, 14);

  // MACD
  let macd: MACDValue | null = null;
  if (ema12 !== null && ema26 !== null) {
    const macdLine = ema12 - ema26;
    // Signal line = EMA(9) of MACD line — approximate
    const macdValues: number[] = [];
    for (let i = 0; i < Math.min(closes.length - 26, 30); i++) {
      const e12 = calcEMA(closes.slice(i), 12);
      const e26 = calcEMA(closes.slice(i), 26);
      if (e12 !== null && e26 !== null) macdValues.push(e12 - e26);
    }
    const signalLine = macdValues.length >= 9
      ? macdValues.slice(0, 9).reduce((a, b) => a + b, 0) / 9
      : macdLine;
    const histogram = macdLine - signalLine;
    const interp: 'bullish' | 'bearish' | 'neutral' =
      histogram > 0 && macdLine > 0 ? 'bullish' :
      histogram < 0 && macdLine < 0 ? 'bearish' : 'neutral';
    macd = {
      macdLine: round(macdLine),
      signalLine: round(signalLine),
      histogram: round(histogram),
      interpretation: interp,
    };
  }

  // Bollinger Bands
  let bollinger: BollingerValue | null = null;
  if (sma20 !== null && closes.length >= 20) {
    const slice = closes.slice(0, 20);
    const variance = slice.reduce((a, b) => a + (b - sma20) ** 2, 0) / 20;
    const sd = Math.sqrt(variance);
    const upper = sma20 + 2 * sd;
    const lower = sma20 - 2 * sd;
    const bandwidth = (upper - lower) / sma20;
    const percentB = sd > 0 ? (closes[0] - lower) / (upper - lower) : 0.5;

    const interp: 'bullish' | 'bearish' | 'neutral' =
      percentB < 0.2 ? 'bullish' : // Near lower band — potential reversal up
      percentB > 0.8 ? 'bearish' : // Near upper band — potential reversal down
      'neutral';

    bollinger = {
      upper: round(upper),
      middle: round(sma20),
      lower: round(lower),
      percentB: round(percentB, 3),
      bandwidth: round(bandwidth, 4),
      interpretation: interp,
    };
  }

  // Stochastic
  const stochastic = calcStochastic(rawData, 14, 3);

  // Volume Analysis
  const avgVol20 = calcSMA(volumes, 20);
  let volumeAnalysis: VolumeAnalysisValue | null = null;
  if (avgVol20 && volumes.length > 0 && avgVol20 > 0) {
    const ratio = volumes[0] / avgVol20;
    volumeAnalysis = {
      currentVolume: volumes[0],
      avgVolume20: Math.round(avgVol20),
      volumeRatio: round(ratio),
      interpretation: ratio > 1.5 ? 'bullish' : ratio < 0.5 ? 'bearish' : 'neutral',
    };
  }

  // OBV (On Balance Volume)
  let obvVal: number | null = null;
  if (closes.length >= 2) {
    const reversed = [...closes].reverse();
    const revVols = [...volumes].reverse();
    let obv = 0;
    for (let i = 1; i < reversed.length; i++) {
      if (reversed[i] > reversed[i - 1]) obv += revVols[i];
      else if (reversed[i] < reversed[i - 1]) obv -= revVols[i];
    }
    obvVal = obv;
  }

  // Support & Resistance (from swing high/low of last 20 days)
  let supportVal: number | null = null;
  let resistanceVal: number | null = null;
  if (rawData.length >= 20) {
    const recent20 = rawData.slice(0, 20);
    const lows = recent20.map(r => r.low).filter(v => v > 0);
    const highs = recent20.map(r => r.high);
    if (lows.length > 0) supportVal = Math.min(...lows);
    if (highs.length > 0) resistanceVal = Math.max(...highs);
  }

  // --- Build Signals ---
  const signals: TechnicalSignalItem[] = [];
  const price = currentPrice || 0;

  // MA Signals
  if (sma50 !== null) {
    signals.push({
      name: 'Price vs SMA50',
      value: price > sma50 ? 'Di atas SMA50' : 'Di bawah SMA50',
      interpretation: price > sma50 ? 'bullish' : 'bearish',
      weight: 0.15,
    });
  }
  if (sma200 !== null) {
    signals.push({
      name: 'Price vs SMA200',
      value: price > sma200 ? 'Di atas SMA200' : 'Di bawah SMA200',
      interpretation: price > sma200 ? 'bullish' : 'bearish',
      weight: 0.15,
    });
  }
  if (sma50 !== null && sma200 !== null) {
    const cross = sma50 > sma200 ? 'Golden Cross' : 'Death Cross';
    signals.push({
      name: 'MA Cross',
      value: cross,
      interpretation: sma50 > sma200 ? 'bullish' : 'bearish',
      weight: 0.10,
    });
  }

  // RSI
  if (rsi14 !== null) {
    let rsiInterp: 'bullish' | 'bearish' | 'neutral' = 'neutral';
    let rsiLabel = `RSI: ${round(rsi14)}`;
    if (rsi14 < 30) { rsiInterp = 'bullish'; rsiLabel += ' (Oversold)'; }
    else if (rsi14 > 70) { rsiInterp = 'bearish'; rsiLabel += ' (Overbought)'; }
    else if (rsi14 >= 40 && rsi14 <= 60) { rsiInterp = 'neutral'; rsiLabel += ' (Ideal entry zone)'; }
    signals.push({ name: 'RSI (14)', value: rsiLabel, interpretation: rsiInterp, weight: 0.15 });
  }

  // MACD
  if (macd) {
    signals.push({
      name: 'MACD',
      value: `Histogram: ${macd.histogram > 0 ? '+' : ''}${macd.histogram}`,
      interpretation: macd.interpretation,
      weight: 0.15,
    });
  }

  // Bollinger
  if (bollinger) {
    signals.push({
      name: 'Bollinger %B',
      value: `%B: ${(bollinger.percentB * 100).toFixed(1)}%`,
      interpretation: bollinger.interpretation,
      weight: 0.10,
    });
  }

  // Volume
  if (volumeAnalysis) {
    signals.push({
      name: 'Volume',
      value: `${volumeAnalysis.volumeRatio}x rata-rata`,
      interpretation: volumeAnalysis.interpretation,
      weight: 0.10,
    });
  }

  // Stochastic
  if (stochastic) {
    signals.push({
      name: 'Stochastic',
      value: `%K: ${stochastic.k}, %D: ${stochastic.d}`,
      interpretation: stochastic.interpretation,
      weight: 0.10,
    });
  }

  // --- Score Calculation ---
  let scoreResult: TechnicalScoreResult | null = null;

  if (signals.length >= 3) {
    // Trend Score (30%)
    let trendScore = 50;
    if (sma50 !== null && price > sma50) trendScore += 15;
    if (sma200 !== null && price > sma200) trendScore += 15;
    if (sma50 !== null && sma200 !== null && sma50 > sma200) trendScore += 10;
    if (macd && macd.macdLine > 0) trendScore += 10;
    trendScore = clamp(trendScore);

    // Momentum Score (30%)
    let momentumScore = 50;
    if (rsi14 !== null) {
      if (rsi14 >= 40 && rsi14 <= 60) momentumScore += 15; // ideal zone
      else if (rsi14 < 30) momentumScore += 20; // oversold = buy opportunity
      else if (rsi14 > 70) momentumScore -= 20; // overbought = risky
    }
    if (macd && macd.histogram > 0) momentumScore += 10;
    if (stochastic && stochastic.k < 30) momentumScore += 10;
    momentumScore = clamp(momentumScore);

    // Volatility Score (20%)
    let volatilityScore = 50;
    if (bollinger) {
      if (bollinger.percentB >= 0.2 && bollinger.percentB <= 0.5) volatilityScore += 20;
      if (bollinger.bandwidth < 0.1) volatilityScore += 10; // tight bands = breakout potential
    }
    volatilityScore = clamp(volatilityScore);

    // Volume Score (20%)
    let volScore = 50;
    if (volumeAnalysis) {
      if (volumeAnalysis.volumeRatio > 1.5) volScore += 20;
      else if (volumeAnalysis.volumeRatio > 1.0) volScore += 10;
      else if (volumeAnalysis.volumeRatio < 0.5) volScore -= 15;
    }
    volScore = clamp(volScore);

    const overall = Math.round(
      trendScore * 0.30 + momentumScore * 0.30 +
      volatilityScore * 0.20 + volScore * 0.20
    );

    const bullishCount = signals.filter(s => s.interpretation === 'bullish').length;
    const bearishCount = signals.filter(s => s.interpretation === 'bearish').length;
    const summary = bullishCount > bearishCount
      ? `${bullishCount} sinyal bullish vs ${bearishCount} bearish`
      : bearishCount > bullishCount
      ? `${bearishCount} sinyal bearish vs ${bullishCount} bullish`
      : `${bullishCount} sinyal mixed`;

    scoreResult = {
      overall: clamp(overall),
      trendScore,
      momentumScore,
      volatilityScore,
      volumeScore: volScore,
      signalSummary: summary,
      confidence: dataPoints >= 200 ? 'high' : dataPoints >= 100 ? 'medium' : 'low',
    };
  }

  const noDataReason = `Data historis belum cukup (tersedia ${dataPoints} dari ${MINIMUM_DATA_POINTS} hari yang dibutuhkan)`;

  return {
    code: stockCode,
    date: today,
    currentPrice,
    dataPoints,
    minimumRequired: MINIMUM_DATA_POINTS,

    indicators: {
      sma20: indVal(sma20, price, noDataReason),
      sma50: indVal(sma50, price, noDataReason),
      sma200: indVal(sma200, price, dataPoints < 200 ? `Data historis belum cukup (tersedia ${dataPoints} dari 200 hari yang dibutuhkan)` : noDataReason),
      ema12: indVal(ema12, price, noDataReason),
      ema26: indVal(ema26, price, noDataReason),
      macd,
      rsi14: {
        value: rsi14 !== null ? round(rsi14) : null,
        formatted: rsi14 !== null ? round(rsi14).toString() : '—',
        interpretation: rsi14 !== null
          ? (rsi14 < 30 ? 'bullish' : rsi14 > 70 ? 'bearish' : 'neutral')
          : undefined,
        unavailableReason: rsi14 === null ? noDataReason : undefined,
      },
      bollingerBands: bollinger,
      stochastic,
      atr14: {
        value: atr14 !== null ? round(atr14) : null,
        formatted: atr14 !== null ? round(atr14).toString() : '—',
        unavailableReason: atr14 === null ? noDataReason : undefined,
      },
      obv: {
        value: obvVal,
        formatted: obvVal !== null ? obvVal.toLocaleString('id-ID') : '—',
        unavailableReason: obvVal === null ? noDataReason : undefined,
      },
      volumeAnalysis,
      support: {
        value: supportVal,
        formatted: supportVal !== null ? supportVal.toLocaleString('id-ID') : '—',
        unavailableReason: supportVal === null ? noDataReason : undefined,
      },
      resistance: {
        value: resistanceVal,
        formatted: resistanceVal !== null ? resistanceVal.toLocaleString('id-ID') : '—',
        unavailableReason: resistanceVal === null ? noDataReason : undefined,
      },
    },

    signals,
    score: scoreResult,
  };
}

function indVal(value: number | null, price: number, reason: string): IndicatorValue {
  if (value === null) return { value: null, formatted: '—', unavailableReason: reason };
  return {
    value: round(value),
    formatted: round(value).toLocaleString('id-ID'),
    interpretation: price > value ? 'bullish' : price < value ? 'bearish' : 'neutral',
  };
}

function emptyIndicators(reason: string): TechnicalMetrics['indicators'] {
  const empty: IndicatorValue = { value: null, formatted: '—', unavailableReason: reason };
  return {
    sma20: empty, sma50: empty, sma200: empty,
    ema12: empty, ema26: empty,
    macd: null, rsi14: empty,
    bollingerBands: null, stochastic: null,
    atr14: empty, obv: empty,
    volumeAnalysis: null,
    support: empty, resistance: empty,
  };
}

function round(v: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(v * factor) / factor;
}

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}
