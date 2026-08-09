'use client';

import useSWR from 'swr';
import styles from './SystemStatus.module.css';

const fetcher = (url: string) => fetch(url).then(res => res.json());

interface SystemStatusData {
  success: boolean;
  apiKeys: {
    gemini: { configured: boolean; status: string };
    zapi: { configured: boolean; status: string };
    goapi: { configured: boolean; status: string };
  };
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

  const { apiKeys, modules, dataStats } = data;
  const isGeminiMissing = !apiKeys.gemini.configured;
  const isDataEmpty = dataStats.stockDailyRows === 0;

  return (
    <div className={styles.container}>
      {/* Warning Banners */}
      {isGeminiMissing && (
        <div className={`${styles.banner} ${styles.bannerWarning}`}>
          <span className={styles.bannerBadge}>PERINGATAN</span>
          <span>
            <strong>LLM Narrative Tidak Aktif:</strong> GEMINI_API_KEY belum terkonfigurasi. Modul Narasi akan menampilkan data eksplisit tidak tersedia (tanpa skor palsu).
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
