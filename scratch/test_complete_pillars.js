// ============================================================================
// Verification Script — Test Ingestion, Technical Indicators, Fundamentals & Bandarmology
// Run: node scratch/test_complete_pillars.js
// ============================================================================

const fs = require('fs');
const path = require('path');

// Parse .env.local keys manually to avoid requiring 'dotenv'
try {
  const envContent = fs.readFileSync(path.resolve(__dirname, '../.env.local'), 'utf8');
  const lines = envContent.split('\n');
  for (const line of lines) {
    const match = line.match(/^\s*([^#=\s]+)\s*=\s*(.*)$/);
    if (match) {
      const key = match[1].trim();
      let value = match[2].trim();
      if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
      if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
      process.env[key] = value;
    }
  }
  console.log('[ENV] Manually loaded environment variables from .env.local');
} catch (err) {
  console.warn('[ENV] Could not read .env.local file:', err.message);
}

// Require our TS/JS services directly (Node 24 supports ts files natively)
const { getDb } = require('../src/lib/db/connection.ts');
const { ingestStockHistory } = require('../src/lib/services/stock-history-ingestion.ts');
const { analyzeFundamentals } = require('../src/lib/services/fundamental-analyzer.ts');
const { analyzeBandarmology } = require('../src/lib/services/bandarmology-analyzer.ts');
const { analyzeTechnical } = require('../src/lib/services/technical-analyzer.ts');
const { analyzeStockNarrative } = require('../src/lib/services/narrative-analyzer.ts');

async function runTest() {
  const db = getDb();
  const ticker = 'UNTR'; // PT United Tractors Tbk

  console.log('====================================================================');
  console.log(`[TEST] Starting complete validation for ${ticker}...`);
  console.log('====================================================================');

  // Clear previous records for UNTR to test fresh ingestion
  console.log(`[1] Cleaning old data for ${ticker} from DB...`);
  db.prepare('DELETE FROM stock_daily WHERE stock_code = ?').run(ticker);
  db.prepare('DELETE FROM financial_data WHERE stock_code = ?').run(ticker);
  db.prepare('DELETE FROM stock_broker_summary WHERE stock_code = ?').run(ticker);
  db.prepare('DELETE FROM news_articles WHERE stock_codes_json LIKE ?').run(`%"${ticker}"%`);
  db.prepare('DELETE FROM narrative_analysis WHERE stock_code = ?').run(ticker);

  // 1. Ingest Stock History (this should also fetch financials and broker summaries!)
  console.log(`\n[2] Ingesting history & fundamentals & broker summary for ${ticker}...`);
  const ingestStart = Date.now();
  const ingestResult = await ingestStockHistory(ticker, 250); // limit to 250 days for speed
  console.log(`    Ingest Result: ${ingestResult.recordsInserted} daily records inserted (${ingestResult.fromDate} to ${ingestResult.toDate})`);
  console.log(`    Time taken: ${((Date.now() - ingestStart) / 1000).toFixed(2)}s`);

  // Verify that financials were actually written
  const finCount = db.prepare('SELECT COUNT(*) as cnt FROM financial_data WHERE stock_code = ?').get(ticker);
  const bsCount = db.prepare('SELECT COUNT(*) as cnt FROM stock_broker_summary WHERE stock_code = ?').get(ticker);
  console.log(`    Financial records stored in DB: ${finCount.cnt}`);
  console.log(`    Broker summary records stored in DB: ${bsCount.cnt}`);

  // 2. Technical Indicators Analysis
  console.log('\n[3] Running Technical Indicator Analysis...');
  const techMetrics = analyzeTechnical(ticker);
  console.log(`    SMA 20: ${techMetrics.indicators.sma20.formatted} (Value: ${techMetrics.indicators.sma20.value})`);
  console.log(`    SMA 50: ${techMetrics.indicators.sma50.formatted} (Value: ${techMetrics.indicators.sma50.value})`);
  console.log(`    SMA 200: ${techMetrics.indicators.sma200.formatted} (Value: ${techMetrics.indicators.sma200.value})`);
  console.log(`    RSI 14: ${techMetrics.indicators.rsi14.formatted} (Value: ${techMetrics.indicators.rsi14.value})`);
  console.log(`    MACD: ${techMetrics.indicators.macd ? 'Calculated successfully' : 'N/A'}`);

  // 3. Fundamental Analysis
  console.log('\n[4] Running Fundamental Analysis...');
  const fundMetrics = analyzeFundamentals(ticker);
  console.log(`    Market Cap: ${fundMetrics.valuation.marketCap.formatted}`);
  console.log(`    PE Annualized: ${fundMetrics.valuation.peRatioAnnualized.formatted}`);
  console.log(`    PBV: ${fundMetrics.valuation.pbv.formatted}`);
  console.log(`    ROE: ${fundMetrics.profitability.roe.formatted}`);
  console.log(`    Current Ratio: ${fundMetrics.solvency.currentRatio.formatted}`);
  console.log(`    Free Cash Flow: ${fundMetrics.solvency.freeCashFlow.formatted}`);
  console.log(`    Dividend Yield: ${fundMetrics.dividend.dividendYield.formatted}`);
  console.log(`    Operating Cash Flow: ${fundMetrics.cashFlow.operatingCashFlow.formatted}`);

  // 4. Bandarmology Analysis
  console.log('\n[5] Running Bandarmology Analysis...');
  const bandarMetrics = analyzeBandarmology(ticker);
  console.log(`    Institutional Activity Note: ${bandarMetrics.institutionalActivity.note}`);
  console.log(`    Signals:`, bandarMetrics.signals.map(s => s.description));
  console.log(`    Bandarmology Score:`, bandarMetrics.score);

  // 5. Narrative Analysis (Targeted Google News + OpenRouter Nemotron)
  console.log('\n[6] Running Narrative Analysis (Targeted Google News + Nemotron)...');
  const narrativeStart = Date.now();
  const narrativeMetrics = await analyzeStockNarrative(ticker, 'PT United Tractors Tbk');
  console.log(`    Time taken: ${((Date.now() - narrativeStart) / 1000).toFixed(2)}s`);
  if (narrativeMetrics) {
    console.log(`    Narrative Direction: ${narrativeMetrics.narrativeDirection}`);
    console.log(`    Narrative Strength: ${narrativeMetrics.narrativeStrength}`);
    console.log(`    Narrative Summary:\n    "${narrativeMetrics.narrativeSummary}"`);
    console.log(`    Sources cited:`, narrativeMetrics.sources.map(s => `${s.source} (${s.publishedAt.split('T')[0]})`));
  } else {
    console.log('    Narrative skipped (no articles found).');
  }

  console.log('\n====================================================================');
  console.log('[TEST] Validation completed successfully!');
  console.log('====================================================================');
}

runTest().catch(err => {
  console.error('[TEST] Verification script failed:', err);
});
