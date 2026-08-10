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

import { IndexAlphaAdapter } from '../src/lib/data-sources/indexalpha-adapter';

async function run() {
  const adapter = new IndexAlphaAdapter();
  console.log('Adapter isAvailable:', await adapter.isAvailable());
  
  try {
    console.log('Fetching broker summary for TLKM...');
    const brokerSummary = await adapter.getBrokerSummary({ code: 'TLKM', date: '2026-08-07' });
    console.log('Broker Summary Result count:', brokerSummary.length);
    if (brokerSummary.length > 0) {
      console.log('Sample broker summary:', JSON.stringify(brokerSummary[0], null, 2));
    }
  } catch (err) {
    console.error('Broker summary failed:', err);
  }

  try {
    console.log('Fetching foreign flow for TLKM...');
    const foreignFlow = await adapter.getForeignFlow({ code: 'TLKM', date: '2026-08-07' });
    console.log('Foreign Flow Result:', JSON.stringify(foreignFlow, null, 2));
  } catch (err) {
    console.error('Foreign flow failed:', err);
  }
}

run();
