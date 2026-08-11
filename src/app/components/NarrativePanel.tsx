'use client';

import { useState, useCallback } from 'react';
import useSWR from 'swr';
import styles from './NarrativePanel.module.css';
import NarrativeCard from './NarrativeCard';
import type { NarrativeAnalysis } from '@/lib/data-sources/types';

// --- SWR Fetcher ---

const fetcher = (url: string) => fetch(url).then(res => {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
});

interface NarrativeApiResponse {
  success: boolean;
  data: NarrativeAnalysis[];
  count: number;
  totalAnalyzed?: number;
  date: string | null;
  disclaimer: string;
  error?: string;
}

// --- Main Panel Component ---

export default function NarrativePanel() {
  const [isCollecting, setIsCollecting] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastAction, setLastAction] = useState<string | null>(null);

  const { data, error, isLoading, mutate } = useSWR<NarrativeApiResponse>(
    '/api/narrative?limit=50',
    fetcher,
    {
      refreshInterval: 60000, // refresh every 60s
      revalidateOnFocus: false,
      dedupingInterval: 10000,
    }
  );

  // --- Action Handlers ---

  const handleCollectNews = useCallback(async () => {
    setIsCollecting(true);
    setLastAction(null);
    try {
      const res = await fetch('/api/narrative/collect', { method: 'POST' });
      const result = await res.json();
      if (result.success) {
        setLastAction(`✓ Collected ${result.rss.totalInserted + result.corporateActions.inserted} new articles`);
      } else {
        setLastAction(`✗ Collection failed: ${result.error}`);
      }
    } catch (err) {
      setLastAction(`✗ Error: ${err instanceof Error ? err.message : 'Unknown'}`);
    } finally {
      setIsCollecting(false);
    }
  }, []);

  const handleAnalyze = useCallback(async () => {
    setIsAnalyzing(true);
    setLastAction(null);
    try {
      const res = await fetch('/api/narrative/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const result = await res.json();
      if (result.success) {
        setLastAction(
          `✓ Analyzed ${result.analyzed} stocks (${result.skipped} skipped, ${result.failed} failed)`
        );
        mutate(); // Refresh the data
      } else {
        setLastAction(`✗ Analysis failed: ${result.error}`);
      }
    } catch (err) {
      setLastAction(`✗ Error: ${err instanceof Error ? err.message : 'Unknown'}`);
    } finally {
      setIsAnalyzing(false);
    }
  }, [mutate]);

  const handleRefresh = useCallback(() => {
    mutate();
  }, [mutate]);

  // --- Render ---

  const narratives = data?.data || [];
  const hasData = narratives.length > 0;
  const isBusy = isCollecting || isAnalyzing;

  return (
    <div className={styles.panel} id="narrative-panel">
      {/* Disclaimer */}
      <div className={styles.disclaimer}>
        <span className={styles.disclaimerIcon}>PERINGATAN</span>
        <span>
          <strong>Disclaimer:</strong> Narrative Intelligence bukan rekomendasi investasi.
          Hasil analisis narasi wajib divalidasi silang dengan skor fundamental, bandarmologi,
          dan teknikal sebelum masuk ke keputusan akhir asymmetric bet.
          Narasi semata tidak cukup untuk mengambil posisi.
        </span>
      </div>

      {/* Panel Header */}
      <div className={styles.panelHeader}>
        <div className={styles.panelTitleContainer}>
          <div className={styles.panelTitle}>
            <span className={styles.panelTitleTag}>NARRATIVE</span>
            <h2 className={styles.panelTitleText}>
              Top Narrative Stocks
              {hasData && (
                <span className={styles.panelTitleCount}>
                  ({narratives.length} saham)
                </span>
              )}
            </h2>
          </div>
          <p className={styles.panelSubtitle}>
            Menampilkan {narratives.length} saham dengan sinyal narasi terkuat dari total {data?.totalAnalyzed || narratives.length || 0} saham syariah yang dianalisis hari ini.
          </p>
        </div>

        <div className={styles.panelActions}>
          <button
            className={styles.actionBtn}
            onClick={handleCollectNews}
            disabled={isBusy}
            id="btn-collect-news"
            title="Kumpulkan berita terbaru dari RSS feeds"
          >
            {isCollecting ? 'Collecting...' : 'Collect News'}
          </button>

          <button
            className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
            onClick={handleAnalyze}
            disabled={isBusy}
            id="btn-analyze-narratives"
            title="Jalankan analisis LLM untuk narasi terbaru"
          >
            {isAnalyzing ? 'Analyzing...' : 'Analyze Narratives'}
          </button>

          <button
            className={styles.actionBtn}
            onClick={handleRefresh}
            disabled={isBusy}
            id="btn-refresh-narratives"
            title="Refresh data"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Status Bar */}
      {(lastAction || isLoading || error) && (
        <div className={styles.statusBar}>
          <span
            className={`${styles.statusDot} ${
              error
                ? styles.statusDotError
                : isLoading
                ? styles.statusDotLoading
                : styles.statusDotSuccess
            }`}
          />
          {error
            ? `Error loading data: ${error.message}`
            : isLoading
            ? 'Loading narrative data...'
            : lastAction || `Last updated: ${data?.date || '—'}`
          }
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        // Skeleton Loading
        <div className={styles.cardsGrid}>
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} index={i} />
          ))}
        </div>
      ) : hasData ? (
        // Narrative Cards
        <div className={styles.cardsGrid}>
          {narratives.map((narrative, index) => (
            <NarrativeCard
              key={narrative.code}
              narrative={narrative}
              rank={index}
            />
          ))}
        </div>
      ) : (
        // Empty State
        <div className={styles.emptyState}>
          <span className={styles.emptyTag}>NARRATIVE DATA EMPTY</span>
          <h3 className={styles.emptyTitle}>Belum Ada Data Narasi</h3>
          <p className={styles.emptyDesc}>
            Mulai dengan mengumpulkan berita terbaru dari sumber-sumber finansial Indonesia,
            lalu jalankan analisis LLM untuk menghasilkan Narrative Intelligence.
          </p>
          <div className={styles.emptyActions}>
            <button
              className={styles.actionBtn}
              onClick={handleCollectNews}
              disabled={isBusy}
            >
              {isCollecting ? 'Collecting...' : '1. Collect News'}
            </button>
            <button
              className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
              onClick={handleAnalyze}
              disabled={isBusy}
            >
              {isAnalyzing ? 'Analyzing...' : '2. Analyze Narratives'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Skeleton Card ---

function SkeletonCard({ index }: { index: number }) {
  return (
    <div
      className={styles.skeletonCard}
      style={{ animationDelay: `${index * 0.08}s` }}
    >
      <div className={styles.skeletonHeader}>
        <div className={styles.skeletonLine} style={{ width: '80px', height: '20px' }} />
        <div className={styles.skeletonLine} style={{ width: '120px', height: '14px' }} />
        <div style={{ flex: 1 }} />
        <div className={styles.skeletonLine} style={{ width: '60px', height: '20px', borderRadius: '9999px' }} />
      </div>
      <div style={{ display: 'flex', gap: '16px', alignItems: 'center', marginBottom: '16px' }}>
        <div className={styles.skeletonCircle} />
        <div style={{ flex: 1 }}>
          <div className={styles.skeletonLine} style={{ width: '120px', height: '10px', marginBottom: '6px' }} />
          <div className={styles.skeletonLine} style={{ width: '160px', height: '8px' }} />
        </div>
      </div>
      <div style={{ marginBottom: '12px' }}>
        <div className={styles.skeletonLine} style={{ width: '100%', height: '10px', marginBottom: '6px' }} />
        <div className={styles.skeletonLine} style={{ width: '90%', height: '10px', marginBottom: '6px' }} />
        <div className={styles.skeletonLine} style={{ width: '75%', height: '10px' }} />
      </div>
      <div className={styles.skeletonLine} style={{ width: '100px', height: '10px' }} />
    </div>
  );
}
