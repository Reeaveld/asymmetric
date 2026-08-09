'use client';

import { useState } from 'react';
import type { FullAnalysisResult } from '@/lib/services/asymmetric-calculator';
import FundamentalDetail from './FundamentalDetail';
import TechnicalDetail from './TechnicalDetail';
import BandarmologyDetail from './BandarmologyDetail';
import NarrativeCard from './NarrativeCard';
import UnavailableModule from './UnavailableModule';
import styles from './StockDetail.module.css';

interface StockDetailProps {
  stock: FullAnalysisResult;
  onClose: () => void;
}

type TabType = 'overview' | 'fundamental' | 'technical' | 'bandarmology' | 'narrative';

export default function StockDetail({ stock, onClose }: StockDetailProps) {
  const [activeTab, setActiveTab] = useState<TabType>('overview');

  const {
    code,
    name,
    currentPrice,
    changePercent,
    asymmetricScore,
    fundamentalScore,
    technicalScore,
    bandarmologyScore,
    narrativeScore,
    modulesAvailable,
    confidence,
    targetUpsidePercent,
    estimatedDownsidePercent,
    riskRewardRatio,
    meetsThreshold,
    shariaStatus,
    explanation,
    limitations,
    fundamental,
    technical,
    bandarmology,
    narrative,
  } = stock;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={e => e.stopPropagation()}>
        {/* Modal Header */}
        <div className={styles.modalHeader}>
          <div className={styles.stockTitleGroup}>
            <div className={styles.codeBadge}>{code}</div>
            <div>
              <h2 className={styles.stockName}>{name}</h2>
              <div className={styles.stockPriceMeta}>
                {currentPrice ? (
                  <span className={styles.price}>Rp {currentPrice.toLocaleString('id-ID')}</span>
                ) : (
                  <span className={styles.priceNull}>Harga tidak tersedia</span>
                )}
                {changePercent !== null && (
                  <span className={`${styles.change} ${changePercent >= 0 ? styles.positive : styles.negative}`}>
                    {changePercent >= 0 ? '+' : ''}{changePercent.toFixed(2)}%
                  </span>
                )}
                <span className={`${styles.shariaBadge} ${shariaStatus === 'COMPLIANT' ? styles.shariaOk : ''}`}>
                  ISSI {shariaStatus}
                </span>
              </div>
            </div>
          </div>

          <div className={styles.headerRight}>
            <div className={styles.asymmetricBox}>
              <span className={styles.asymmetricLabel}>ASYMMETRIC SCORE</span>
              <span className={styles.asymmetricValue}>
                {asymmetricScore !== null ? asymmetricScore.toFixed(2) : '—'}
              </span>
              {meetsThreshold && <span className={styles.thresholdTag}>TARGET PASSED (≥ 1:3)</span>}
            </div>
            <button className={styles.closeBtn} onClick={onClose}>✕</button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className={styles.tabsBar}>
          <TabButton id="overview" label="Ringkasan 4-Pilar" active={activeTab} onClick={setActiveTab} />
          <TabButton id="fundamental" label="Fundamental" active={activeTab} onClick={setActiveTab} available={modulesAvailable.fundamental} score={fundamentalScore} />
          <TabButton id="technical" label="Teknikal" active={activeTab} onClick={setActiveTab} available={modulesAvailable.technical} score={technicalScore} />
          <TabButton id="bandarmology" label="Bandarmologi" active={activeTab} onClick={setActiveTab} available={modulesAvailable.bandarmology} score={bandarmologyScore} />
          <TabButton id="narrative" label="Narasi Intelligence" active={activeTab} onClick={setActiveTab} available={modulesAvailable.narrative} score={narrativeScore} />
        </div>

        {/* Modal Content Area */}
        <div className={styles.modalContent}>
          {activeTab === 'overview' && (
            <div className={styles.overviewTab}>
              {/* Asymmetric Rationale Box */}
              <div className={styles.rationaleBox}>
                <h3 className={styles.rationaleTitle}>EVALUASI ASYMMETRIC BET</h3>
                <p className={styles.rationaleText}>{explanation}</p>
                {limitations.length > 0 && (
                  <div className={styles.limitationsList}>
                    <strong>Keterbatasan Data:</strong>
                    <ul>
                      {limitations.map((lim, i) => (
                        <li key={i}>{lim}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Risk/Reward & Upside/Downside Cards */}
              <div className={styles.riskRewardGrid}>
                <div className={styles.rrCard}>
                  <span className={styles.rrLabel}>Est. Target Upside</span>
                  <span className={`${styles.rrVal} ${styles.positive}`}>
                    {targetUpsidePercent !== null ? `+${targetUpsidePercent.toFixed(1)}%` : '—'}
                  </span>
                  <span className={styles.rrSub}>Berdasarkan PBV mean & resistance</span>
                </div>
                <div className={styles.rrCard}>
                  <span className={styles.rrLabel}>Est. Downside Risk</span>
                  <span className={`${styles.rrVal} ${styles.negative}`}>
                    {estimatedDownsidePercent !== null ? `-${estimatedDownsidePercent.toFixed(1)}%` : '—'}
                  </span>
                  <span className={styles.rrSub}>Berdasarkan support & ATR stop-loss</span>
                </div>
                <div className={styles.rrCard}>
                  <span className={styles.rrLabel}>Risk : Reward Ratio</span>
                  <span className={styles.rrVal}>
                    {riskRewardRatio !== null ? `1 : ${riskRewardRatio.toFixed(1)}` : '—'}
                  </span>
                  <span className={styles.rrSub}>Target threshold ≥ 1:3.0</span>
                </div>
                <div className={styles.rrCard}>
                  <span className={styles.rrLabel}>Confidence Level</span>
                  <span className={styles.rrVal}>{confidence.toUpperCase()}</span>
                  <span className={styles.rrSub}>Berdasarkan kelengkapan 4 pilar</span>
                </div>
              </div>

              {/* 4 Pillars Summary Grid */}
              <h4 className={styles.subHeader}>Rincian Skor 4 Pilar:</h4>
              <div className={styles.pillarsGrid}>
                <PillarSummaryCard
                  name="Fundamental"
                  code="FD"
                  score={fundamentalScore}
                  available={modulesAvailable.fundamental}
                  onClick={() => setActiveTab('fundamental')}
                />
                <PillarSummaryCard
                  name="Teknikal"
                  code="TA"
                  score={technicalScore}
                  available={modulesAvailable.technical}
                  onClick={() => setActiveTab('technical')}
                />
                <PillarSummaryCard
                  name="Bandarmologi"
                  code="BM"
                  score={bandarmologyScore}
                  available={modulesAvailable.bandarmology}
                  onClick={() => setActiveTab('bandarmology')}
                />
                <PillarSummaryCard
                  name="Narasi"
                  code="NR"
                  score={narrativeScore}
                  available={modulesAvailable.narrative}
                  onClick={() => setActiveTab('narrative')}
                />
              </div>
            </div>
          )}

          {activeTab === 'fundamental' && <FundamentalDetail data={fundamental} />}
          {activeTab === 'technical' && <TechnicalDetail data={technical} />}
          {activeTab === 'bandarmology' && <BandarmologyDetail data={bandarmology} />}
          {activeTab === 'narrative' && (
            <div className={styles.narrativeTab}>
              {narrative ? (
                <NarrativeCard
                  narrative={{
                    code,
                    name,
                    date: narrative.analyzedAt ? narrative.analyzedAt.split('T')[0] : '',
                    narrativeStrength: narrative.narrativeStrength,
                    narrativeSummary: narrative.narrativeSummary || 'Belum ada ringkasan',
                    narrativeDirection: narrative.narrativeDirection || 'neutral',
                    catalysts: [],
                    sources: [],
                    narrativeAge: narrative.narrativeAge || 'stale',
                    crossSourceConfirmation: narrative.crossSourceConfirmation,
                    llmModel: narrative.llmModel || '',
                    analyzedAt: narrative.analyzedAt || '',
                  }}
                  rank={0}
                />
              ) : (
                <UnavailableModule
                  moduleName="Narasi"
                  reason="Belum ada hasil analisis narasi LLM untuk emiten ini."
                  requiredAction="Jalankan pengumpulan berita dan analisis LLM dari tombol 'Analyze Narratives'."
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TabButton({
  id,
  label,
  active,
  onClick,
  available,
  score,
}: {
  id: TabType;
  label: string;
  active: TabType;
  onClick: (t: TabType) => void;
  available?: boolean;
  score?: number | null;
}) {
  const isActive = active === id;
  const isAvailable = available !== false;

  return (
    <button
      className={`${styles.tabBtn} ${isActive ? styles.tabActive : ''} ${!isAvailable ? styles.tabDisabled : ''}`}
      onClick={() => onClick(id)}
    >
      <span>{label}</span>
      {score !== undefined && score !== null && (
        <span className={styles.tabScoreBadge}>{score}</span>
      )}
      {available === false && <span className={styles.tabNaBadge}>N/A</span>}
    </button>
  );
}

function PillarSummaryCard({
  name,
  code,
  score,
  available,
  onClick,
}: {
  name: string;
  code: string;
  score: number | null;
  available: boolean;
  onClick: () => void;
}) {
  return (
    <div className={styles.pillarCard} onClick={onClick}>
      <div className={styles.pillarTop}>
        <span><strong className={styles.pillarTag}>{code}</strong> {name}</span>
        <span className={styles.pillarArrow}>→</span>
      </div>
      <div className={styles.pillarScore}>
        {available && score !== null ? (
          <span className={styles.scoreVal}>{score} <small>/100</small></span>
        ) : (
          <span className={styles.scoreNa}>TIDAK TERSEDIA</span>
        )}
      </div>
    </div>
  );
}
