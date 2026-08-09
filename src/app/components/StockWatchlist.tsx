'use client';

import { useState, useMemo } from 'react';
import type { FullAnalysisResult } from '@/lib/services/asymmetric-calculator';
import StockDetail from './StockDetail';
import styles from './StockWatchlist.module.css';

interface StockWatchlistProps {
  stocks: FullAnalysisResult[];
  isLoading: boolean;
  onRefresh: () => void;
}

type SortField = 'asymmetricScore' | 'code' | 'fundamentalScore' | 'technicalScore' | 'bandarmologyScore' | 'narrativeScore';

export default function StockWatchlist({ stocks, isLoading, onRefresh }: StockWatchlistProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<SortField>('asymmetricScore');
  const [sortAsc, setSortAsc] = useState(false);
  const [onlyThreshold, setOnlyThreshold] = useState(false);
  const [selectedStock, setSelectedStock] = useState<FullAnalysisResult | null>(null);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const filteredStocks = useMemo(() => {
    return stocks
      .filter(s => {
        const matchesSearch = s.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
          s.name.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesThreshold = !onlyThreshold || s.meetsThreshold;
        return matchesSearch && matchesThreshold;
      })
      .sort((a, b) => {
        let valA: number | string | null = a[sortField];
        let valB: number | string | null = b[sortField];

        if (sortField === 'narrativeScore') {
          valA = a.narrativeScore;
          valB = b.narrativeScore;
        }

        if (valA === null && valB === null) return 0;
        if (valA === null) return 1;
        if (valB === null) return -1;

        if (typeof valA === 'string' && typeof valB === 'string') {
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }

        return sortAsc
          ? (valA as number) - (valB as number)
          : (valB as number) - (valA as number);
      });
  }, [stocks, searchTerm, sortField, sortAsc, onlyThreshold]);

  return (
    <div className={styles.container}>
      {/* Controls Bar */}
      <div className={styles.controlsBar}>
        <div className={styles.searchBox}>
          <input
            type="text"
            placeholder="Cari emiten (e.g. BBRI, TLKM)..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className={styles.searchInput}
          />
          {searchTerm && (
            <button className={styles.clearBtn} onClick={() => setSearchTerm('')}>✕</button>
          )}
        </div>

        <div className={styles.filterGroup}>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={onlyThreshold}
              onChange={e => setOnlyThreshold(e.target.checked)}
            />
            <span>Filter Risk/Reward ≥ 1:3</span>
          </label>

          <button className={styles.refreshBtn} onClick={onRefresh} disabled={isLoading}>
            {isLoading ? 'Memuat Data...' : 'Refresh Watchlist'}
          </button>
        </div>
      </div>

      {/* Watchlist Table */}
      <div className={styles.tableContainer}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.thRank}>#</th>
              <th className={styles.thStock} onClick={() => handleSort('code')}>
                Emiten {sortField === 'code' && (sortAsc ? '▲' : '▼')}
              </th>
              <th className={styles.thNum}>Harga Terakhir</th>
              <th className={styles.thScore} onClick={() => handleSort('fundamentalScore')}>
                Fundamental {sortField === 'fundamentalScore' && (sortAsc ? '▲' : '▼')}
              </th>
              <th className={styles.thScore} onClick={() => handleSort('technicalScore')}>
                Teknikal {sortField === 'technicalScore' && (sortAsc ? '▲' : '▼')}
              </th>
              <th className={styles.thScore} onClick={() => handleSort('bandarmologyScore')}>
                Bandarmologi {sortField === 'bandarmologyScore' && (sortAsc ? '▲' : '▼')}
              </th>
              <th className={styles.thScore} onClick={() => handleSort('narrativeScore')}>
                Narasi {sortField === 'narrativeScore' && (sortAsc ? '▲' : '▼')}
              </th>
              <th className={`${styles.thScore} ${styles.thAsymmetric}`} onClick={() => handleSort('asymmetricScore')}>
                Asymmetric Score {sortField === 'asymmetricScore' && (sortAsc ? '▲' : '▼')}
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={i} className={styles.skeletonRow}>
                  <td colSpan={8}><div className={styles.skeletonBar} /></td>
                </tr>
              ))
            ) : filteredStocks.length > 0 ? (
              filteredStocks.map((stock, idx) => (
                <tr
                  key={stock.code}
                  className={`${styles.tr} ${stock.meetsThreshold ? styles.trHighlight : ''}`}
                  onClick={() => setSelectedStock(stock)}
                >
                  <td className={styles.tdRank}>{idx + 1}</td>
                  <td className={styles.tdStock}>
                    <div className={styles.stockCell}>
                      <span className={styles.code}>{stock.code}</span>
                      <span className={styles.name}>{stock.name}</span>
                    </div>
                  </td>
                  <td className={styles.tdNum}>
                    {stock.currentPrice ? (
                      <div className={styles.priceCell}>
                        <span>Rp {stock.currentPrice.toLocaleString('id-ID')}</span>
                        {stock.changePercent !== null && (
                          <small className={stock.changePercent >= 0 ? styles.positive : styles.negative}>
                            {stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%
                          </small>
                        )}
                      </div>
                    ) : (
                      <span className={styles.nullText}>—</span>
                    )}
                  </td>
                  <td className={styles.tdScore}>
                    <ScoreBadge score={stock.fundamentalScore} available={stock.modulesAvailable.fundamental} />
                  </td>
                  <td className={styles.tdScore}>
                    <ScoreBadge score={stock.technicalScore} available={stock.modulesAvailable.technical} />
                  </td>
                  <td className={styles.tdScore}>
                    <ScoreBadge score={stock.bandarmologyScore} available={stock.modulesAvailable.bandarmology} />
                  </td>
                  <td className={styles.tdScore}>
                    <ScoreBadge score={stock.narrativeScore} available={stock.modulesAvailable.narrative} />
                  </td>
                  <td className={`${styles.tdScore} ${styles.tdAsymmetric}`}>
                    {stock.asymmetricScore !== null ? (
                      <div className={styles.asymmetricCell}>
                        <span className={styles.asymmetricBadge}>
                          {stock.asymmetricScore.toFixed(2)}
                        </span>
                        {stock.meetsThreshold && <span className={styles.candidatePill}>BUY</span>}
                      </div>
                    ) : (
                      <span className={styles.nullText}>N/A</span>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={8} className={styles.emptyCell}>
                  Belum ada saham yang memenuhi kriteria filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Stock Detail Modal */}
      {selectedStock && (
        <StockDetail stock={selectedStock} onClose={() => setSelectedStock(null)} />
      )}
    </div>
  );
}

function ScoreBadge({ score, available }: { score: number | null; available: boolean }) {
  if (!available || score === null) {
    return <span className={styles.naBadge}>N/A</span>;
  }

  let colorClass = styles.scoreMid;
  if (score >= 70) colorClass = styles.scoreHigh;
  else if (score < 45) colorClass = styles.scoreLow;

  return <span className={`${styles.scoreBadge} ${colorClass}`}>{score}</span>;
}
