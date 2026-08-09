'use client';

import { useState } from 'react';
import styles from './NarrativeCard.module.css';
import type {
  NarrativeAnalysis,
  NarrativeAge,
  NarrativeDirection,
} from '@/lib/data-sources/types';

interface NarrativeCardProps {
  narrative: NarrativeAnalysis;
  rank: number;
  style?: React.CSSProperties;
}

// --- Score color computation ---

function getScoreColor(score: number): string {
  if (score >= 0.8) return '#10b981'; // green
  if (score >= 0.6) return '#6366f1'; // indigo
  if (score >= 0.4) return '#eab308'; // yellow
  if (score >= 0.2) return '#f97316'; // orange
  return '#ef4444';                   // red
}

// --- Direction config ---

const DIRECTION_CONFIG: Record<NarrativeDirection, {
  label: string;
  icon: string;
  className: string;
}> = {
  bullish: { label: 'Bullish', icon: '↑', className: 'directionBullish' },
  bearish: { label: 'Bearish', icon: '↓', className: 'directionBearish' },
  mixed: { label: 'Mixed', icon: '↔', className: 'directionMixed' },
  neutral: { label: 'Neutral', icon: '—', className: 'directionNeutral' },
};

// --- Age config ---

const AGE_CONFIG: Record<NarrativeAge, {
  label: string;
  icon: string;
  className: string;
}> = {
  breaking: { label: 'Breaking', icon: 'BREAKING', className: 'ageBreaking' },
  fresh: { label: 'Fresh', icon: 'FRESH', className: 'ageFresh' },
  recent: { label: 'Recent', icon: 'RECENT', className: 'ageRecent' },
  aging: { label: 'Aging', icon: 'AGING', className: 'ageAging' },
  stale: { label: 'Stale', icon: 'STALE', className: 'ageStale' },
};

export default function NarrativeCard({ narrative, rank, style }: NarrativeCardProps) {
  const [sourcesExpanded, setSourcesExpanded] = useState(false);

  const hasScore = narrative.narrativeStrength !== null && narrative.narrativeStrength !== undefined;
  const strengthVal = hasScore ? narrative.narrativeStrength! : 0;
  const scoreColor = getScoreColor(strengthVal);

  const dirConfig = narrative.narrativeDirection
    ? DIRECTION_CONFIG[narrative.narrativeDirection]
    : DIRECTION_CONFIG.neutral;
  const ageConfig = AGE_CONFIG[narrative.narrativeAge] || AGE_CONFIG.stale;

  // SVG gauge calculations
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - strengthVal);

  // Extract unique media sources
  const mediaSources = Array.from(new Set(narrative.sources.map(s => s.source)));

  return (
    <div
      className={styles.card}
      style={{ animationDelay: `${rank * 0.06}s`, ...style }}
      id={`narrative-card-${narrative.code}`}
    >
      {/* Rank */}
      <span className={styles.rank}>#{rank + 1}</span>

      {/* Header */}
      <div className={styles.header}>
        <div className={styles.stockInfo}>
          <span className={styles.stockCode}>{narrative.code}</span>
          <span className={styles.stockName}>{narrative.name}</span>
        </div>
        <div className={styles.badges}>
          <span className={`${styles.directionBadge} ${styles[dirConfig.className]}`}>
            {dirConfig.icon} {dirConfig.label}
          </span>
          <span className={`${styles.ageBadge} ${styles[ageConfig.className]}`}>
            {ageConfig.icon} {ageConfig.label}
          </span>
        </div>
      </div>

      {/* Media Sources Bar */}
      {mediaSources.length > 0 && (
        <div className={styles.mediaPills}>
          <span className={styles.mediaPillsLabel}>Sumber Berita:</span>
          {mediaSources.map((s, idx) => (
            <span key={idx} className={styles.mediaPill}>
              {s}
            </span>
          ))}
        </div>
      )}

      {/* Score Gauge + Details */}
      <div className={styles.scoreSection}>
        <div className={styles.scoreGauge}>
          <svg viewBox="0 0 56 56">
            <circle
              className={styles.scoreGaugeBg}
              cx="28" cy="28" r={radius}
            />
            <circle
              className={styles.scoreGaugeBar}
              cx="28" cy="28" r={radius}
              stroke={hasScore ? scoreColor : '#64748b'}
              strokeDasharray={circumference}
              strokeDashoffset={hasScore ? strokeDashoffset : circumference}
            />
          </svg>
          <span className={styles.scoreValue}>
            {hasScore ? (strengthVal * 100).toFixed(0) : '—'}
          </span>
        </div>
        <div className={styles.scoreDetails}>
          <span className={styles.scoreLabel}>
            {hasScore ? 'Narrative Strength' : 'Analisis Narasi Terkini'}
          </span>
          <div className={styles.crossSourceBar}>
            <span className={styles.crossSourceLabel}>
              Konfirmasi Lintas Media: {(narrative.crossSourceConfirmation * 100).toFixed(0)}%
            </span>
            <div className={styles.crossSourceTrack}>
              <div
                className={styles.crossSourceFill}
                style={{ width: `${narrative.crossSourceConfirmation * 100}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Narrative Summary */}
      <div className={styles.summary}>
        <p className={styles.summaryText}>{narrative.narrativeSummary}</p>
      </div>

      {/* Catalysts */}
      {narrative.catalysts.length > 0 && (
        <div className={styles.catalysts}>
          {narrative.catalysts.map((cat, i) => (
            <span
              key={i}
              className={`${styles.catalystTag} ${
                cat.direction === 'positive' && cat.impact === 'high'
                  ? styles.catalystHigh
                  : cat.direction === 'negative'
                  ? styles.catalystNegative
                  : ''
              }`}
            >
              {cat.type}
              {cat.impact === 'high' && ' ★'}
            </span>
          ))}
        </div>
      )}

      {/* Sources (expandable) */}
      <button
        className={styles.sourcesToggle}
        onClick={() => setSourcesExpanded(!sourcesExpanded)}
        aria-expanded={sourcesExpanded}
        id={`sources-toggle-${narrative.code}`}
      >
        <span
          className={`${styles.sourcesToggleIcon} ${sourcesExpanded ? styles.sourcesToggleIconOpen : ''}`}
        >
          ▶
        </span>
        Buka {narrative.sources.length} artikel berita terkait
        <span style={{ color: 'var(--text-muted)', marginLeft: 'auto' }}>
          {narrative.date}
        </span>
      </button>

      {sourcesExpanded && (
        <div className={styles.sourcesList}>
          {narrative.sources.map((src, i) => (
            <div key={i} className={styles.sourceItem}>
              <span className={styles.sourceDot} />
              <div className={styles.sourceInfo}>
                <span className={styles.sourceTitle}>
                  <a href={src.url} target="_blank" rel="noopener noreferrer">
                    {src.title} ↗
                  </a>
                </span>
                <span className={styles.sourceMeta}>
                  {src.source} · {formatDate(src.publishedAt)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}
