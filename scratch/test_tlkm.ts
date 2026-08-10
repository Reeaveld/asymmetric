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

import { ingestStockHistory } from '../src/lib/services/stock-history-ingestion';
import { getDb } from '../src/lib/db/connection';

async function test() {
  console.log('Testing ingestion for TLKM...');
  try {
    const res = await ingestStockHistory('TLKM', 200);
    console.log('History Ingest Result:', res);

    const db = getDb();
    const fin = db.prepare('SELECT * FROM financial_data WHERE stock_code = ?').all('TLKM');
    console.log('TLKM Financials in DB:', JSON.stringify(fin, null, 2));
  } catch (err) {
    console.error('Ingestion failed with error:', err);
  }
}

test();
