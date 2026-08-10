import fs from 'fs';
import path from 'path';

// Load env.local
const envPath = path.resolve('.env.local');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split('\n').forEach(line => {
    const match = line.match(/^\s*([^#=\s]+)\s*=\s*(.*)\s*$/);
    if (match) {
      let val = match[2].trim();
      if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
      if (val.startsWith("'") && val.endsWith("'")) val = val.slice(1, -1);
      process.env[match[1]] = val;
    }
  });
}

import { getDb } from '../src/lib/db/connection';
import { analyzeFundamentals } from '../src/lib/services/fundamental-analyzer';
import { analyzeTechnicals } from '../src/lib/services/technical-analyzer';
import { analyzeBandarmology } from '../src/lib/services/bandarmology-analyzer';
import { collectAllNews } from '../src/lib/services/news-collector';

async function verify() {
  console.log('--- RUNNING NEWS COLLECTION ---');
  try {
    const newsResult = await collectAllNews();
    console.log('News Collection Result:', JSON.stringify(newsResult.results, null, 2));
  } catch (err) {
    console.error('News collection failed:', err);
  }

  console.log('\n--- VERIFYING PILLAR METRICS ---');
  const samples = ['BBCA', 'TLKM', 'ASII', 'UNVR', 'SIDO', 'KLBF', 'PTBA', 'ADRO', 'ACES', 'BRIS'];
  
  for (const s of samples) {
    console.log(`\n================ ${s} ================`);
    
    // Technical
    try {
      const tech = analyzeTechnicals(s);
      console.log(`[Technical] Price: ${tech.currentPrice}, DataPoints: ${tech.dataPoints}, Overall Score: ${tech.score?.overall ?? 'N/A'}`);
      if (tech.score) {
        console.log(`  Indicators - RSI14: ${tech.indicators.rsi14.value}, SMA20: ${tech.indicators.sma20.value}, SMA200: ${tech.indicators.sma200.value}`);
      } else {
        console.log(`  Unavailable indicators:`);
        Object.entries(tech.indicators).forEach(([k, v]) => {
          if (v && (v as any).unavailableReason) {
            console.log(`    ${k}: ${(v as any).unavailableReason}`);
          }
        });
      }
    } catch (err) {
      console.error(`[Technical] Error for ${s}:`, err);
    }

    // Fundamental
    try {
      const fund = analyzeFundamentals(s);
      console.log(`[Fundamental] Overall Score: ${fund.score?.overall ?? 'N/A'}`);
      console.log(`  Metrics - PE: ${fund.valuation.peRatioAnnualized.value}, PBV: ${fund.valuation.pbv.value}, ROE: ${fund.profitability.roe.value}, DER: ${fund.solvency.der.value}`);
      console.log(`  Growth - Revenue Growth: ${fund.growth.revenueGrowthYoY.value}, Earnings Growth: ${fund.growth.earningsGrowthYoY.value}`);
      if (fund.growth.revenueGrowthYoY.unavailableReason) {
        console.log(`    Growth Unavailable Reason: ${fund.growth.revenueGrowthYoY.unavailableReason}`);
      }
    } catch (err) {
      console.error(`[Fundamental] Error for ${s}:`, err);
    }

    // Bandarmology
    try {
      const bandar = analyzeBandarmology(s);
      console.log(`[Bandarmology] Overall Score: ${bandar.score?.overall ?? 'N/A'}, Availability:`, bandar.dataAvailability);
      if (bandar.score) {
        console.log(`  Signals count: ${bandar.signals.length}`);
        bandar.signals.forEach(sig => console.log(`    - ${sig.description}`));
      }
    } catch (err) {
      console.error(`[Bandarmology] Error for ${s}:`, err);
    }
  }
}

verify();
