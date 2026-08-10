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

import { seedCompleteIssiData } from '../src/lib/services/data-seeder';

async function run() {
  console.log('Starting seedCompleteIssiData...');
  try {
    const result = await seedCompleteIssiData((current, total, code) => {
      if (current % 50 === 0 || current === total) {
        console.log(`Progress: [${current}/${total}] Seeded ${code}`);
      }
    });
    console.log('Seeding result:', result);
  } catch (err) {
    console.error('Seeding failed:', err);
  }
}

run();
