'use client';

import { useState } from 'react';
import useSWR from 'swr';
import SystemStatus from './SystemStatus';
import StockWatchlist from './StockWatchlist';
import NarrativePanel from './NarrativePanel';
import type { FullAnalysisResult } from '@/lib/services/asymmetric-calculator';
import styles from './Dashboard.module.css';

const fetcher = (url: string) => fetch(url).then(res => {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
});

interface DashboardApiResponse {
  success: boolean;
  data: FullAnalysisResult[];
  count: number;
  totalStocks: number;
  meetsThresholdCount: number;
  highConfidenceCount: number;
  error?: string;
}

export default function Dashboard() {
  const [activeView, setActiveView] = useState<'watchlist' | 'narrative'>('watchlist');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const { data, error, isLoading, mutate } = useSWR<DashboardApiResponse>(
    '/api/dashboard?limit=100',
    fetcher,
    {
      refreshInterval: 60000,
      revalidateOnFocus: false,
    }
  );

  const handleRunAnalysis = async () => {
    setIsAnalyzing(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runNarrative: true }),
      });
      const result = await res.json();
      if (result.success) {
        setActionMessage(result.message);
        mutate();
      } else {
        setActionMessage(`Gagal: ${result.error}`);
      }
    } catch (err) {
      setActionMessage(`Gagal: ${err instanceof Error ? err.message : 'Terjadi kesalahan'}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRunSeeding = async () => {
    setIsSeeding(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/system/seed', { method: 'POST' });
      const result = await res.json();
      if (result.success) {
        setActionMessage(result.message);
        mutate();
      } else {
        setActionMessage(`Gagal: ${result.error}`);
      }
    } catch (err) {
      setActionMessage(`Gagal: ${err instanceof Error ? err.message : 'Terjadi kesalahan'}`);
    } finally {
      setIsSeeding(false);
    }
  };

  const stocks = data?.data || [];
  const meetsThresholdCount = data?.meetsThresholdCount || 0;
  const totalStocks = data?.totalStocks || 0;
  const highConfidenceCount = data?.highConfidenceCount || 0;

  return (
    <div className={styles.container}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerBrand}>
          <div>
            <div className={styles.titleContainer}>
              <h1 className={styles.brandTitle}>Asymmetric Bet Analyzer</h1>
              <span className={styles.scopeBadge}>ISSI Scope</span>
            </div>
            <p className={styles.brandSub}>
              Platform Analisis 4-Pilar: Fundamental · Teknikal · Bandarmologi · Narasi
            </p>
          </div>
        </div>

        <div className={styles.headerActions}>
          <button
            className={styles.seedBtn}
            onClick={handleRunSeeding}
            disabled={isSeeding || isAnalyzing}
          >
            {isSeeding ? 'Ingesti Data...' : 'Ingesti Data 200D'}
          </button>
          <button
            className={styles.analyzeBtn}
            onClick={handleRunAnalysis}
            disabled={isAnalyzing || isSeeding}
          >
            {isAnalyzing ? 'Proses Analisis...' : 'Jalankan Analisis 4-Pilar'}
          </button>
        </div>
      </header>

      {/* Action Message Bar */}
      {actionMessage && (
        <div className={styles.actionBanner}>
          <span>{actionMessage}</span>
          <button onClick={() => setActionMessage(null)}>✕</button>
        </div>
      )}

      {/* Stats Cards */}
      <div className={styles.statsGrid}>
        <StatCard
          label="Total Emiten ISSI"
          value={totalStocks.toString()}
          sub="Konstituen Aktif"
        />
        <StatCard
          label="Risk/Reward ≥ 1:3"
          value={meetsThresholdCount.toString()}
          sub="Asymmetric Candidates"
          highlight
        />
        <StatCard
          label="High Confidence"
          value={highConfidenceCount.toString()}
          sub="4 Pilar Aktif 100%"
        />
        <StatCard
          label="Status Sistem"
          value={error ? 'ERROR' : isLoading ? 'LOADING' : 'ONLINE'}
          sub={data ? `${stocks.length} Saham Terhitung` : 'Menghubungkan...'}
        />
      </div>

      {/* System Status Banner */}
      <SystemStatus />

      {/* View Switcher Tabs */}
      <div className={styles.viewTabs}>
        <button
          className={`${styles.viewTab} ${activeView === 'watchlist' ? styles.viewTabActive : ''}`}
          onClick={() => setActiveView('watchlist')}
        >
          Watchlist 4-Pillar
        </button>
        <button
          className={`${styles.viewTab} ${activeView === 'narrative' ? styles.viewTabActive : ''}`}
          onClick={() => setActiveView('narrative')}
        >
          Narrative Intelligence
        </button>
      </div>

      {/* Active View Content */}
      <main className={styles.mainContent}>
        {activeView === 'watchlist' ? (
          <StockWatchlist
            stocks={stocks}
            isLoading={isLoading}
            onRefresh={() => mutate()}
          />
        ) : (
          <NarrativePanel />
        )}
      </main>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  highlight = false,
}: {
  label: string;
  value: string;
  sub: string;
  highlight?: boolean;
}) {
  return (
    <div className={`${styles.statCard} ${highlight ? styles.statCardHighlight : ''}`}>
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statValue}>{value}</span>
      <span className={styles.statSub}>{sub}</span>
    </div>
  );
}
