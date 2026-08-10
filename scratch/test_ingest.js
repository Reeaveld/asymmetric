// Load env
const fs = require('fs');
const path = require('path');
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

const { ingestStockHistory } = require('../src/lib/services/stock-history-ingestion');

async function test() {
  console.log('Testing ingestion for BBCA...');
  try {
    const res = await ingestStockHistory('BBCA', 200);
    console.log('Result:', res);
  } catch (err) {
    console.error('Ingestion failed with error:', err);
  }
}

test();
