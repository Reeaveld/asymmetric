'use client';

import type { FundamentalMetrics, MetricValue } from '@/lib/services/fundamental-analyzer';
import UnavailableModule from './UnavailableModule';
import styles from './FundamentalDetail.module.css';

interface FundamentalDetailProps {
  data: FundamentalMetrics | null;
}

export default function FundamentalDetail({ data }: FundamentalDetailProps) {
  if (!data || !data.dataAvailability.hasFinancialData && !data.dataAvailability.hasStockDaily) {
    return (
      <UnavailableModule
        moduleName="Fundamental"
        reason="Data laporan keuangan dan harga saham belum tersedia di database untuk emiten ini."
        requiredAction="Jalankan ingesti data 200D dari tombol di header."
      />
    );
  }

  const { valuation, profitability, solvency, dividend, pricePerformance, balanceSheet, incomeStatement, cashFlow, growth, quality, score } = data;

  return (
    <div className={styles.container}>
      {/* Score Overview Card */}
      {score ? (
        <div className={styles.scoreBanner}>
          <div className={styles.scoreMain}>
            <div className={styles.scoreCircle}>
              <span className={styles.scoreNumber}>{score.overall}</span>
              <span className={styles.scoreLabel}>/ 100</span>
            </div>
            <div className={styles.scoreTextGroup}>
              <h3 className={styles.scoreTitle}>Fundamental Score</h3>
              <p className={styles.scoreMeta}>
                Dihitung dari {score.metricsUsed} pasang metrik riil · Tingkat Keyakinan:{' '}
                <span className={styles.confidenceBadge}>{score.confidence.toUpperCase()}</span>
              </p>
            </div>
          </div>
          <div className={styles.scoreSubGrid}>
            <SubScore label="Valuasi" value={score.valuationScore} />
            <SubScore label="Profitabilitas" value={score.profitabilityScore} />
            <SubScore label="Pertumbuhan" value={score.growthScore} />
            <SubScore label="Solvabilitas" value={score.solvencyScore} />
            <SubScore label="Kualitas" value={score.qualityScore} />
          </div>
        </div>
      ) : (
        <div className={styles.noScoreAlert}>
          Data fundamental parsial — belum cukup untuk menghitung skor agregat utuh. Metrik individu ditampilkan di bawah.
        </div>
      )}

      {/* Grid Sections */}
      <div className={styles.sectionsGrid}>
        {/* CURRENT VALUATION */}
        <SectionCard title="CURRENT VALUATION">
          <MetricRow label="Market Cap" metric={valuation.marketCap} />
          <MetricRow label="P/E Ratio (Annualized)" metric={valuation.peRatioAnnualized} />
          <MetricRow label="P/E Ratio (TTM)" metric={valuation.peRatioTTM} />
          <MetricRow label="PBV Ratio" metric={valuation.pbv} />
          <MetricRow label="EV / EBITDA" metric={valuation.evToEbitda} />
          <MetricRow label="EV / EBIT" metric={valuation.evToEbit} />
          {valuation.pbvBand && (
            <div className={styles.bandBox}>
              <span className={styles.bandTitle}>PBV Band Position: <strong>{valuation.pbvBand.position.toUpperCase()}</strong></span>
              <div className={styles.bandStats}>
                <span>-2SD: {valuation.pbvBand.minus2SD}</span>
                <span>Mean: {valuation.pbvBand.mean}</span>
                <span>+2SD: {valuation.pbvBand.plus2SD}</span>
                <span>Cur: <strong>{valuation.pbvBand.current}</strong></span>
              </div>
            </div>
          )}
        </SectionCard>

        {/* PROFITABILITY */}
        <SectionCard title="PROFITABILITY">
          <MetricRow label="Gross Profit Margin" metric={profitability.grossProfitMargin} />
          <MetricRow label="Operating Margin" metric={profitability.operatingMargin} />
          <MetricRow label="Net Profit Margin" metric={profitability.netProfitMargin} />
          <MetricRow label="Return on Equity (ROE)" metric={profitability.roe} highlight />
          <MetricRow label="Return on Assets (ROA)" metric={profitability.roa} />
        </SectionCard>

        {/* SOLVENCY */}
        <SectionCard title="SOLVENCY">
          <MetricRow label="Debt to Equity Ratio (DER)" metric={solvency.der} />
          <MetricRow label="Debt to Assets Ratio" metric={solvency.debtToAssets} />
          <MetricRow label="Interest Coverage" metric={solvency.interestCoverage} />
          <MetricRow label="Current Ratio" metric={solvency.currentRatio} />
          <MetricRow label="Free Cash Flow" metric={solvency.freeCashFlow} />
        </SectionCard>

        {/* DIVIDEND */}
        <SectionCard title="DIVIDEND">
          <MetricRow label="Dividend Yield (TTM)" metric={dividend.dividendYield} highlight />
          <MetricRow label="Payout Ratio" metric={dividend.payoutRatio} />
          <StaticRow label="Ex-Date Terakhir" value={dividend.lastExDate || '—'} />
          <StaticRow label="Cash / Saham Terakhir" value={dividend.lastCashPerShare ? `Rp ${dividend.lastCashPerShare}` : '—'} />
        </SectionCard>

        {/* PRICE PERFORMANCE */}
        <SectionCard title="PRICE PERFORMANCE">
          <MetricRow label="Return 1-Hari" metric={pricePerformance.return1D} colored />
          <MetricRow label="Return 1-Minggu" metric={pricePerformance.return5D} colored />
          <MetricRow label="Return 1-Bulan" metric={pricePerformance.return1M} colored />
          <MetricRow label="Return 3-Bulan" metric={pricePerformance.return3M} colored />
          <MetricRow label="Return 6-Bulan" metric={pricePerformance.return6M} colored />
          <MetricRow label="Return YTD" metric={pricePerformance.returnYTD} colored highlight />
          <MetricRow label="Return 1-Tahun" metric={pricePerformance.return1Y} colored />
          <MetricRow label="52-Week High" metric={pricePerformance.high52W} />
          <MetricRow label="52-Week Low" metric={pricePerformance.low52W} />
          <MetricRow label="Jarak dari 52W High" metric={pricePerformance.distanceFrom52WH} />
        </SectionCard>

        {/* BALANCE SHEET */}
        <SectionCard title="BALANCE SHEET">
          <MetricRow label="Total Aset" metric={balanceSheet.totalAssets} />
          <MetricRow label="Total Liabilitas" metric={balanceSheet.totalLiabilities} />
          <MetricRow label="Total Ekuitas" metric={balanceSheet.totalEquity} highlight />
          <MetricRow label="Hutang Berbunga" metric={balanceSheet.interestBearingDebt} />
          <MetricRow label="Jumlah Saham Beredar" metric={balanceSheet.sharesOutstanding} />
        </SectionCard>

        {/* INCOME STATEMENT */}
        <SectionCard title="INCOME STATEMENT">
          <MetricRow label="Pendapatan (Revenue)" metric={incomeStatement.revenue} highlight />
          <MetricRow label="Beban Pokok Pendapatan" metric={incomeStatement.costOfRevenue} />
          <MetricRow label="Laba Kotor (Gross Profit)" metric={incomeStatement.grossProfit} />
          <MetricRow label="Laba Usaha (EBIT)" metric={incomeStatement.operatingIncome} />
          <MetricRow label="Laba Bersih (Net Income)" metric={incomeStatement.netIncome} highlight />
          <MetricRow label="Laba Per Saham (EPS)" metric={incomeStatement.eps} />
        </SectionCard>

        {/* CASH FLOW STATEMENT */}
        <SectionCard title="CASH FLOW STATEMENT">
          <MetricRow label="Arus Kas Operasi" metric={cashFlow.operatingCashFlow} />
          <MetricRow label="Belanja Modal (CapEx)" metric={cashFlow.capitalExpenditure} />
          <MetricRow label="Free Cash Flow" metric={cashFlow.freeCashFlowValue} />
          <p className={styles.noteText}>Status: {cashFlow.note}</p>
        </SectionCard>

        {/* GROWTH & QUALITY */}
        <SectionCard title="GROWTH & QUALITY">
          <MetricRow label="Pertumbuhan Revenue (YoY)" metric={growth.revenueGrowthYoY} colored />
          <MetricRow label="Pertumbuhan Laba (YoY)" metric={growth.earningsGrowthYoY} colored highlight />
          <MetricRow label="Piotroski F-Score" metric={quality.piotroskiFScore} />
        </SectionCard>
      </div>
    </div>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={styles.sectionCard}>
      <h4 className={styles.sectionTitle}>{title}</h4>
      <div className={styles.metricsList}>{children}</div>
    </div>
  );
}

function MetricRow({
  label,
  metric,
  highlight = false,
  colored = false,
}: {
  label: string;
  metric: MetricValue;
  highlight?: boolean;
  colored?: boolean;
}) {
  const isAvailable = metric.value !== null;
  const isPositive = colored && isAvailable && (metric.value ?? 0) > 0;
  const isNegative = colored && isAvailable && (metric.value ?? 0) < 0;

  return (
    <div className={`${styles.row} ${highlight ? styles.rowHighlight : ''}`}>
      <span className={styles.rowLabel}>{label}</span>
      <span
        className={`${styles.rowValue} ${
          !isAvailable ? styles.rowValueNull : ''
        } ${isPositive ? styles.positive : ''} ${isNegative ? styles.negative : ''}`}
        title={metric.unavailableReason}
      >
        {metric.formatted}
      </span>
    </div>
  );
}

function StaticRow({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.row}>
      <span className={styles.rowLabel}>{label}</span>
      <span className={styles.rowValue}>{value}</span>
    </div>
  );
}

function SubScore({ label, value }: { label: string; value: number }) {
  const colorClass =
    value >= 70 ? styles.subHigh : value >= 50 ? styles.subMid : styles.subLow;

  return (
    <div className={styles.subScoreItem}>
      <span className={styles.subLabel}>{label}</span>
      <span className={`${styles.subValue} ${colorClass}`}>{value}</span>
    </div>
  );
}
