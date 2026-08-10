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

async function run() {
  const apiKey = process.env.INDEXALPHA_KEY;
  const ticker = 'TLKM';
  const targetDate = '2026-08-07';
  const url = `https://api.indexalpha.id/foreign-flow?ticker=${ticker}&from=${targetDate}&to=${targetDate}`;
  
  try {
    const res = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Accept': 'application/json',
      }
    });
    const data = (await res.json()) as any;
    const response = data.data;

    // Simulate DB query for close price
    const db = getDb();
    const daily = db.prepare('SELECT close FROM stock_daily WHERE stock_code = ? AND date = ?').get(ticker, targetDate) as { close: number } | undefined;
    const closePrice = daily?.close || 2620;

    const buyShares = Math.round(response.foreign_buy / closePrice);
    const sellShares = Math.round(response.foreign_sell / closePrice);
    const netShares = Math.round(response.net_foreign / closePrice);

    console.log('PARSED FOREIGN FLOW FOR TLKM:', {
      date: targetDate,
      code: ticker,
      close: closePrice,
      foreignBuyShares: buyShares,
      foreignSellShares: sellShares,
      netForeignShares: netShares,
    });
  } catch (e) {
    console.error(e);
  }
}

run();
