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

import { analyzeFundamentals } from '../src/lib/services/fundamental-analyzer';

function test() {
  const result = analyzeFundamentals('TLKM');
  console.log('TLKM Fundamental Analysis Result:');
  console.log('Valuation:', JSON.stringify(result.valuation, null, 2));
  console.log('Profitability:', JSON.stringify(result.profitability, null, 2));
  console.log('Solvency:', JSON.stringify(result.solvency, null, 2));
  console.log('Dividend:', JSON.stringify(result.dividend, null, 2));
  console.log('Balance Sheet:', JSON.stringify(result.balanceSheet, null, 2));
  console.log('Growth:', JSON.stringify(result.growth, null, 2));
  console.log('Score:', JSON.stringify(result.score, null, 2));
}

test();
