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

async function run() {
  const apiKey = process.env.INDEXALPHA_KEY;
  const url = 'https://api.indexalpha.id/foreign-flow?ticker=TLKM&from=2026-08-07&to=2026-08-07';
  try {
    const res = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Accept': 'application/json',
      }
    });
    const data = await res.json();
    console.log('INDEX ALPHA RAW RESPONSE:', JSON.stringify(data, null, 2));
  } catch (e) {
    console.error(e);
  }
}

run();
