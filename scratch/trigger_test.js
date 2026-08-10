// ============================================================================
// Verification Script — Trigger Real HTTP Enpoints on Running Dev Server
// Run: node scratch/trigger_test.js
// ============================================================================

async function testEndpoints() {
  const host = 'http://localhost:3000';
  console.log('====================================================================');
  console.log('[TEST] Fetching System Status...');
  console.log('====================================================================');
  try {
    const res = await fetch(`${host}/api/system/status`);
    const data = await res.json();
    console.log('API Keys status:', JSON.stringify(data.apiKeys, null, 2));
    console.log('Modules readiness:', JSON.stringify(data.modules, null, 2));
    console.log('Data stats:', JSON.stringify(data.dataStats, null, 2));
    console.log('Reliability metrics:', JSON.stringify(data.sourceReliabilityMetrics, null, 2));
  } catch (e) {
    console.error('Failed to get status:', e.message);
  }

  const ticker = 'UNTR';
  console.log('\n====================================================================');
  console.log(`[TEST] Triggering 4-pillar analysis for ${ticker}...`);
  console.log('====================================================================');
  try {
    const res = await fetch(`${host}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codes: [ticker], runNarrative: true })
    });
    const data = await res.json();
    console.log('Analysis trigger result:', JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('Failed to run analysis:', e.message);
  }

  console.log('\n====================================================================');
  console.log(`[TEST] Fetching detailed data for ${ticker} via API...`);
  console.log('====================================================================');
  try {
    const res = await fetch(`${host}/api/stock/${ticker}`);
    const data = await res.json();
    if (data.success) {
      const stock = data.data;
      console.log(`Emiten: ${stock.code} - ${stock.name}`);
      console.log(`Current Price: Rp ${stock.currentPrice}`);
      
      console.log('\n[1] PILAR FUNDAMENTAL (Yahoo quoteSummary Ratios):');
      console.log(`    Market Cap: ${stock.fundamental?.valuation?.marketCap?.formatted}`);
      console.log(`    PE Annualized: ${stock.fundamental?.valuation?.peRatioAnnualized?.formatted}`);
      console.log(`    PE TTM: ${stock.fundamental?.valuation?.peRatioTTM?.formatted}`);
      console.log(`    PBV: ${stock.fundamental?.valuation?.pbv?.formatted}`);
      console.log(`    ROE: ${stock.fundamental?.profitability?.roe?.formatted}`);
      console.log(`    Current Ratio: ${stock.fundamental?.solvency?.currentRatio?.formatted}`);
      console.log(`    Free Cash Flow: ${stock.fundamental?.solvency?.freeCashFlow?.formatted}`);
      console.log(`    Dividend Yield: ${stock.fundamental?.dividend?.dividendYield?.formatted}`);
      console.log(`    Operating Cash Flow: ${stock.fundamental?.cashFlow?.operatingCashFlow?.formatted}`);
      
      console.log('\n[2] PILAR TEKNIKAL (Technical Indicators):');
      console.log(`    SMA 20: ${stock.technical?.indicators?.sma20?.formatted}`);
      console.log(`    SMA 50: ${stock.technical?.indicators?.sma50?.formatted}`);
      console.log(`    SMA 200: ${stock.technical?.indicators?.sma200?.formatted} (${stock.technical?.indicators?.sma200?.unavailableReason || 'OK'})`);
      console.log(`    RSI 14: ${stock.technical?.indicators?.rsi14?.formatted}`);
      
      console.log('\n[3] PILAR BANDARMOLOGI (Index Alpha API summary):');
      console.log(`    Institutional Note: ${stock.bandarmology?.institutionalActivity?.note}`);
      console.log(`    Score:`, stock.bandarmology?.score);
      console.log(`    Signals:`, stock.bandarmology?.signals?.map(s => s.description));
      
      console.log('\n[4] PILAR NARASI (Google News RSS targeted + Nemotron):');
      console.log(`    Narrative Summary: "${stock.narrative?.narrativeSummary}"`);
      console.log(`    Strength Score: ${stock.narrative?.narrativeStrength}`);
      console.log(`    Direction: ${stock.narrative?.narrativeDirection}`);
      console.log(`    Sources cited:`, stock.narrative?.sources?.map(s => `${s.source} (${s.publishedAt.split('T')[0]})`));
    } else {
      console.error('Stock API error:', data.error);
    }
  } catch (e) {
    console.error('Failed to get stock detail:', e.message);
  }
}

testEndpoints();
