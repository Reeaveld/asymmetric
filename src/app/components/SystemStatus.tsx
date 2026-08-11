'use client';

import { useState } from 'react';
import useSWR from 'swr';
import styles from './SystemStatus.module.css';

const fetcher = (url: string) => fetch(url).then(res => res.json());

interface SystemStatusData {
  success: boolean;
  apiKeys: {
    openrouter: { configured: boolean; status: string; model: string; dailyLimitExceeded?: boolean };
    zapi: { configured: boolean; status: string };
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

  const [showAnomalies, setShowAnomalies] = useState(false);
  const [anomaliesList, setAnomaliesList] = useState<any[]>([]);
  const [loadingAnomalies, setLoadingAnomalies] = useState(false);

  if (isLoading || error || !data?.success) return null;

  const { apiKeys, modules, dataStats, sourceReliabilityMetrics } = data;
  const isOpenRouterMissing = !apiKeys.openrouter?.configured;
  const isDataEmpty = dataStats.stockDailyRows === 0;

  const totalAnomalies = sourceReliabilityMetrics?.reduce((sum, m) => sum + m.anomaly_count, 0) || 0;

  const fetchAnomalies = async () => {
    if (showAnomalies) {
      setShowAnomalies(false);
      return;
    }
    setLoadingAnomalies(true);
    try {
      const res = await fetch('/api/system/anomalies');
      const json = await res.json();
      if (json.success) {
        setAnomaliesList(json.data || []);
      }
    } catch (err) {
      console.error('Failed to load anomalies:', err);
    } finally {
      setLoadingAnomalies(false);
      setShowAnomalies(true);
    }
  };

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

      {apiKeys.openrouter?.dailyLimitExceeded && (
        <div className={`${styles.banner} ${styles.bannerWarning}`}>
          <span className={styles.bannerBadge}>LIMIT KUOTA</span>
          <span>
            <strong>Kuota Harian LLM Habis:</strong> Batas gratis harian OpenRouter (50 request) telah tercapai. Analisis narasi hari ini dihentikan agar tidak melebihi batas. Tunggu reset harian atau tambahkan deposit saldo ke akun OpenRouter Anda untuk membuka limit 1000 request/hari.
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
            const isZapi = m.source_name.toLowerCase() === 'zapi';
            return (
              <div key={m.source_name} className={styles.metricsCard}>
                <div className={styles.metricHeader}>
                  <span>Data Source: {m.source_name}</span>
                  <span style={{ color: successRate >= 90 ? '#34d399' : successRate >= 70 ? '#fbbf24' : '#ef4444' }}>
                    {isZapi
                      ? `${successRate}% Coverage (Data broker tersedia)`
                      : `${successRate}% Success`}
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

      {/* Anomalies List Control */}
      {totalAnomalies > 0 && (
        <div className={styles.anomaliesSection}>
          <button className={styles.anomaliesBtn} onClick={fetchAnomalies}>
            {showAnomalies ? 'Hide Flagged Anomalies' : `Show Flagged Anomalies (${totalAnomalies})`}
          </button>

          {showAnomalies && (
            <div className={styles.anomaliesContainer}>
              {loadingAnomalies ? (
                <p>Loading anomalies data...</p>
              ) : anomaliesList.length === 0 ? (
                <p className={styles.noAnomalies}>No active anomalies logged in price validation table.</p>
              ) : (
                <div className={styles.anomaliesTableWrapper}>
                  <table className={styles.anomaliesTable}>
                    <thead>
                      <tr>
                        <th>Stock</th>
                        <th>Date</th>
                        <th>Source</th>
                        <th>Price</th>
                        <th>Prev Price</th>
                        <th>Dev</th>
                        <th>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {anomaliesList.map((a: any, idx: number) => (
                        <tr key={`${a.stockCode}-${idx}`}>
                          <td><strong>{a.stockCode}</strong></td>
                          <td>{a.date}</td>
                          <td>{a.source}</td>
                          <td>Rp {a.closePrice?.toLocaleString('id-ID')}</td>
                          <td>Rp {a.previousPrice?.toLocaleString('id-ID')}</td>
                          <td style={{ color: '#ef4444', fontWeight: 'bold' }}>
                            {a.changePct ? `${(a.changePct * 100).toFixed(1)}%` : '—'}
                          </td>
                          <td>{a.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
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
