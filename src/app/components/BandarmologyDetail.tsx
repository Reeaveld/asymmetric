'use client';

import type { BandarmologyMetrics } from '@/lib/services/bandarmology-analyzer';
import UnavailableModule from './UnavailableModule';
import styles from './BandarmologyDetail.module.css';

interface BandarmologyDetailProps {
  data: BandarmologyMetrics | null;
}

export default function BandarmologyDetail({ data }: BandarmologyDetailProps) {
  if (!data || !data.dataAvailability.hasForeignFlow || !data.score) {
    return (
      <UnavailableModule
        moduleName="Bandarmologi"
        reason="Data transaksi asing (foreign flow) dan transaksi broker belum di-ingest ke database."
        requiredAction="Klik 'Ingesti Data 200D' di header aplikasi."
      />
    );
  }

  const { foreignFlow, institutionalActivity, signals, score } = data;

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
            <h3 className={styles.scoreTitle}>Bandarmology Score</h3>
            <p className={styles.scoreMeta}>
              Tren Foreign Flow:{' '}
              <strong className={foreignFlow.trend === 'accumulating' ? styles.bullishText : foreignFlow.trend === 'distributing' ? styles.bearishText : ''}>
                {(foreignFlow.trend || 'NEUTRAL').toUpperCase()}
              </strong>{' '}
              · Reliability: {score.confidence.toUpperCase()}
            </p>
          </div>
        </div>
        <div className={styles.scoreSubGrid}>
          <SubItem label="Foreign Flow" value={score.foreignFlowScore} />
          <SubItem label="Akumulasi" value={score.accumulationScore} />
          <SubItem label="Anomali Volume" value={score.anomalyScore} />
        </div>
      </div>

      {/* Signals Summary */}
      {signals.length > 0 && (
        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>SINYAL DETEKSI BANDARMOLOGI</h4>
          <div className={styles.signalsList}>
            {signals.map((sig, i) => (
              <div key={i} className={styles.signalCard}>
                <div className={styles.signalHeader}>
                  <span className={styles.signalBadge}>{sig.type.replace('_', ' ').toUpperCase()}</span>
                  <span className={styles.signalConfidence}>Conf: {(sig.confidence * 100).toFixed(0)}%</span>
                </div>
                <p className={styles.signalDesc}>{sig.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grid Details */}
      <div className={styles.grid}>
        {/* FOREIGN FLOW DETAILS */}
        <div className={styles.card}>
          <h4 className={styles.cardTitle}>FOREIGN FLOW BREAKDOWN</h4>
          <Row label="Net Foreign (5 Hari)" metric={foreignFlow.netForeign5D} />
          <Row label="Net Foreign (10 Hari)" metric={foreignFlow.netForeign10D} />
          <Row label="Net Foreign (20 Hari)" metric={foreignFlow.netForeign20D} />
          <Row label="Total Foreign Buy (20D)" metric={foreignFlow.foreignBuyAccumulation} />
          <Row label="Total Foreign Sell (20D)" metric={foreignFlow.foreignSellPressure} />
        </div>

        {/* INSTITUTIONAL vs RETAIL */}
        <div className={styles.card}>
          <h4 className={styles.cardTitle}>INSTITUTIONAL ACTIVITY</h4>
          <p className={styles.noteText}>{institutionalActivity.note}</p>
        </div>
      </div>
    </div>
  );
}

function Row({ label, metric }: { label: string; metric: { formatted: string; interpretation?: string } }) {
  return (
    <div className={styles.row}>
      <span className={styles.label}>{label}</span>
      <span className={`${styles.val} ${metric.interpretation ? styles[metric.interpretation] : ''}`}>
        {metric.formatted}
      </span>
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
