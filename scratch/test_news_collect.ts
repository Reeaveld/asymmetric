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

// Quick parser for XML
async function testFeed(name: string, url: string) {
  console.log(`Fetching feed: ${name} (${url})...`);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) {
      console.log(`  FAIL: HTTP ${res.status}`);
      return;
    }
    const text = await res.text();
    console.log(`  SUCCESS: Fetch OK (${text.length} bytes)`);
    // Quick regex count of items
    const matches = text.match(/<item>/g) || [];
    console.log(`  Items found: ${matches.length}`);
  } catch (err) {
    console.log(`  FAIL: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function run() {
  const feeds = [
    { name: 'CNBC Indonesia Market', url: 'https://www.cnbcindonesia.com/market/rss' },
    { name: 'Katadata Finansial', url: 'https://katadata.co.id/rss/finansial' },
    { name: 'IDX Channel', url: 'https://www.idxchannel.com/rss' },
    { name: 'Bisnis.com Market', url: 'https://market.bisnis.com/rss' },
    { name: 'Kontan Investasi', url: 'https://investasi.kontan.co.id/rss' },
    { name: 'Investor Daily Market', url: 'https://investor.id/rss/market-update' },
  ];

  for (const f of feeds) {
    await testFeed(f.name, f.url);
  }
}

run();
