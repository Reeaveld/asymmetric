'use client';

import useSWR from 'swr';
import styles from './SystemStatus.module.css';

const fetcher = (url: string) => fetch(url).then(res => res.json());

interface SystemStatusData {
  success: boolean;
  apiKeys: {
    openrouter: { configured: boolean; status: string; model: string };
    zapi: { configured: boolean; status: string };
    goapi: { configured: boolean; status: string };
    yahoo: { configured: boolean; status: string };
  };
  sourceReliabilityMetrics?: Array<{
    source_name: string;
    total_fetches: number;
    success_count: number;
    error_count: number;
    anomaly_count: number;
    last_success?: string;
  }>;
  modules: {
    fundamental: { ready: boolean; note: string };
    technical: { ready: boolean; note: string };
    bandarmology: { ready: boolean; note: string };
    narrative: { ready: boolean; note: string };
  };
  dataStats: {
    issiConstituents: number;
    stockDailyRows: number;
    financialRows: number;
    foreignFlowRows: number;
    newsArticles: number;
    narrativeAnalyses: number;
  };
}

export default function SystemStatus() {
  const { data, error, isLoading } = useSWR<SystemStatusData>('/api/system/status', fetcher, {
    refreshInterval: 30000,
  });

  if (isLoading || error || !data?.success) return null;

  const { apiKeys, modules, dataStats, sourceReliabilityMetrics } = data;
  const isOpenRouterMissing = !apiKeys.openrouter?.configured;
  const isDataEmpty = dataStats.stockDailyRows === 0;

  return (
    <div className={styles.container}>
      {/* Warning Banners */}
      {isOpenRouterMissing && (
        <div className={`${styles.banner} ${styles.bannerWarning}`}>
          <span className={styles.bannerBadge}>PERINGATAN</span>
          <span>
            <strong>LLM Narrative Tidak Aktif:</strong> OPENROUTER_API_KEY belum terkonfigurasi. Modul Narasi membutuhkan key OpenRouter (Model: Nemotron-3 Super 120B).
          </span>
        </div>
      )}

      {isDataEmpty && (
        <div className={`${styles.banner} ${styles.bannerInfo}`}>
          <span className={styles.bannerBadgeInfo}>INFORMASI</span>
          <span>
            <strong>Data Market Kosong:</strong> Database belum terisi histori saham. Klik &quot;Ingesti Data 200D&quot; untuk mengaktifkan seluruh modul.
          </span>
        </div>
      )}

      {/* Mini Module Status Bar */}
      <div className={styles.statusBar}>
        <div className={styles.statusGroup}>
          <span className={styles.groupLabel}>MODUL READINESS:</span>

          <StatusBadge
            label="Fundamental"
            ready={modules.fundamental.ready}
            note={modules.fundamental.note}
          />
          <StatusBadge
            label="Teknikal"
            ready={modules.technical.ready}
            note={modules.technical.note}
          />
          <StatusBadge
            label="Bandarmologi"
            ready={modules.bandarmology.ready}
            note={modules.bandarmology.note}
          />
          <StatusBadge
            label="Narasi Intelligence"
            ready={modules.narrative.ready}
            note={modules.narrative.note}
          />
        </div>

        <div className={styles.statsGroup}>
          <span className={styles.statItem}>
            ISSI: <strong>{dataStats.issiConstituents} emiten</strong>
          </span>
          <span className={styles.statItem}>
            OHLCV: <strong>{dataStats.stockDailyRows.toLocaleString('id-ID')} rows</strong>
          </span>
          <span className={styles.statItem}>
            BERITA: <strong>{dataStats.newsArticles.toLocaleString('id-ID')} artikels</strong>
          </span>
        </div>
      </div>

      {/* Data Source Reliability Metrics Dashboard Section */}
      {sourceReliabilityMetrics && sourceReliabilityMetrics.length > 0 && (
        <div className={styles.metricsGrid}>
          {sourceReliabilityMetrics.map((m) => {
            const successRate = m.total_fetches > 0 ? Math.round((m.success_count / m.total_fetches) * 100) : 0;
            return (
              <div key={m.source_name} className={styles.metricsCard}>
                <div className={styles.metricHeader}>
                  <span>Data Source: {m.source_name}</span>
                  <span style={{ color: successRate >= 90 ? '#34d399' : successRate >= 70 ? '#fbbf24' : '#ef4444' }}>
                    {successRate}% Success
                  </span>
                </div>
                <div className={styles.metricRow}>
                  <span>Total Requests:</span>
                  <span className={styles.metricVal}>{m.total_fetches}</span>
                </div>
                <div className={styles.metricRow}>
                  <span>Success/Errors:</span>
                  <span className={styles.metricVal}>{m.success_count} / {m.error_count}</span>
                </div>
                <div className={styles.metricRow}>
                  <span>Anomalies Flagged:</span>
                  <span className={styles.metricVal}>{m.anomaly_count}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ label, ready, note }: { label: string; ready: boolean; note: string }) {
  return (
    <div
      className={`${styles.badge} ${ready ? styles.badgeReady : styles.badgeNotReady}`}
      title={note}
    >
      <span className={styles.dot} />
      <span>{label}</span>
    </div>
  );
}
