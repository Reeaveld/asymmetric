'use client';

import type { TechnicalMetrics } from '@/lib/services/technical-analyzer';
import UnavailableModule from './UnavailableModule';
import styles from './TechnicalDetail.module.css';

interface TechnicalDetailProps {
  data: TechnicalMetrics | null;
}

export default function TechnicalDetail({ data }: TechnicalDetailProps) {
  if (!data || data.dataPoints < data.minimumRequired || !data.score) {
    return (
      <UnavailableModule
        moduleName="Teknikal"
        reason={`Data harga saham belum cukup (${data?.dataPoints || 0} hari tersimpan, minimum ${data?.minimumRequired || 50} hari trading).`}
        requiredAction="Klik 'Ingesti Data 200D' di header aplikasi."
      />
    );
  }

  const { indicators, signals, score, currentPrice, dataPoints } = data;

  return (
    <div className={styles.container}>
      {/* Score Header */}
      <div className={styles.scoreBanner}>
        <div className={styles.scoreMain}>
          <div className={styles.scoreCircle}>
            <span className={styles.scoreNumber}>{score.overall}</span>
            <span className={styles.scoreLabel}>/ 100</span>
          </div>
          <div className={styles.scoreTextGroup}>
            <h3 className={styles.scoreTitle}>Technical Score</h3>
            <p className={styles.scoreMeta}>
              {score.signalSummary} · Based on {dataPoints} trading days
            </p>
          </div>
        </div>
        <div className={styles.scoreSubGrid}>
          <SubItem label="Trend" value={score.trendScore} />
          <SubItem label="Momentum" value={score.momentumScore} />
          <SubItem label="Volatility" value={score.volatilityScore} />
          <SubItem label="Volume" value={score.volumeScore} />
        </div>
      </div>

      {/* Signals Summary */}
      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>SINYAL INDIKATOR UTAMA</h4>
        <div className={styles.signalsGrid}>
          {signals.map((sig, idx) => (
            <div key={idx} className={`${styles.signalCard} ${styles[sig.interpretation]}`}>
              <div className={styles.signalTop}>
                <span className={styles.signalName}>{sig.name}</span>
                <span className={styles.signalBadge}>{sig.interpretation.toUpperCase()}</span>
              </div>
              <span className={styles.signalVal}>{sig.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Detailed Indicator Breakdown */}
      <div className={styles.sectionsGrid}>
        {/* MOVING AVERAGES */}
        <div className={styles.card}>
          <h4 className={styles.cardTitle}>MOVING AVERAGES</h4>
          <Row label="Harga Saat Ini" value={currentPrice ? `Rp ${currentPrice.toLocaleString('id-ID')}` : '—'} />
          <Row label="SMA 20 (Short)" value={indicators.sma20.formatted} interp={indicators.sma20.interpretation} />
          <Row label="SMA 50 (Medium)" value={indicators.sma50.formatted} interp={indicators.sma50.interpretation} />
          <Row label="SMA 200 (Long)" value={indicators.sma200.formatted} interp={indicators.sma200.interpretation} />
          <Row label="EMA 12" value={indicators.ema12.formatted} />
          <Row label="EMA 26" value={indicators.ema26.formatted} />
        </div>

        {/* MOMENTUM & OSCILLATORS */}
        <div className={styles.card}>
          <h4 className={styles.cardTitle}>MOMENTUM & OSCILLATORS</h4>
          <Row label="RSI (14)" value={indicators.rsi14.formatted} interp={indicators.rsi14.interpretation} />
          {indicators.macd && (
            <>
              <Row label="MACD Line" value={indicators.macd.macdLine.toString()} />
              <Row label="Signal Line" value={indicators.macd.signalLine.toString()} />
              <Row label="Histogram" value={indicators.macd.histogram.toString()} interp={indicators.macd.interpretation} />
            </>
          )}
          {indicators.stochastic && (
            <Row label="Stochastic (%K / %D)" value={`${indicators.stochastic.k} / ${indicators.stochastic.d}`} interp={indicators.stochastic.interpretation} />
          )}
        </div>

        {/* VOLATILITY & VOLUME */}
        <div className={styles.card}>
          <h4 className={styles.cardTitle}>VOLATILITAS & VOLUME</h4>
          {indicators.bollingerBands && (
            <>
              <Row label="Bollinger Upper" value={indicators.bollingerBands.upper.toLocaleString('id-ID')} />
              <Row label="Bollinger Middle" value={indicators.bollingerBands.middle.toLocaleString('id-ID')} />
              <Row label="Bollinger Lower" value={indicators.bollingerBands.lower.toLocaleString('id-ID')} />
              <Row label="Bollinger %B" value={`${(indicators.bollingerBands.percentB * 100).toFixed(1)}%`} interp={indicators.bollingerBands.interpretation} />
            </>
          )}
          <Row label="ATR (14)" value={indicators.atr14.formatted} />
          <Row label="OBV" value={indicators.obv.formatted} />
          {indicators.volumeAnalysis && (
            <Row label="Volume vs Rata-rata 20D" value={`${indicators.volumeAnalysis.volumeRatio}x`} interp={indicators.volumeAnalysis.interpretation} />
          )}
        </div>

        {/* SUPPORT & RESISTANCE */}
        <div className={styles.card}>
          <h4 className={styles.cardTitle}>SUPPORT & RESISTANCE (20D)</h4>
          <Row label="Resistance Key" value={indicators.resistance.formatted} />
          <Row label="Support Key" value={indicators.support.formatted} />
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, interp }: { label: string; value: string; interp?: 'bullish' | 'bearish' | 'neutral' }) {
  return (
    <div className={styles.row}>
      <span className={styles.label}>{label}</span>
      <span className={`${styles.val} ${interp ? styles[interp] : ''}`}>{value}</span>
    </div>
  );
}

function SubItem({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.subItem}>
      <span className={styles.subLabel}>{label}</span>
      <span className={styles.subVal}>{value}</span>
    </div>
  );
}
