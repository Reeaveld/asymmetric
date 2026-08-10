const fs = require('fs');
const path = require('path');

// Load .env.local
const envPath = path.resolve('.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const env = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^\s*([^#=\s]+)\s*=\s*(.*)\s*$/);
  if (match) {
    let val = match[2].trim();
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    if (val.startsWith("'") && val.endsWith("'")) val = val.slice(1, -1);
    env[match[1]] = val;
  }
});

const zapiKey = env['ZAPI_KEY'];
const goapiKey = env['GOAPI_KEY'];

console.log('Keys loaded from .env.local:');
console.log('ZAPI_KEY:', zapiKey);
console.log('GOAPI_KEY:', goapiKey);

async function testZapi() {
  console.log('\n--- TESTING zAPI ---');
  // Endpoint 1: base finance:idx/stock-summary
  const url1 = 'https://api.zpi.web.id/v1/finance:idx/stock-summary?length=1';
  console.log('Testing url:', url1);
  try {
    const res = await fetch(url1, {
      headers: {
        'x-api-key': zapiKey,
        'Accept': 'application/json'
      }
    });
    console.log('Status:', res.status, res.statusText);
    const body = await res.text();
    console.log('Response body:', body.slice(0, 500));
  } catch (err) {
    console.error('Error fetching zapi:', err);
  }
}

async function testGoApi() {
  console.log('\n--- TESTING GoAPI ---');
  const url = 'https://api.goapi.io/stock/idx/companies';
  console.log('Testing url:', url);
  try {
    const res = await fetch(url, {
      headers: {
        'Authorization': goapiKey,
        'Accept': 'application/json'
      }
    });
    console.log('Status:', res.status, res.statusText);
    const body = await res.text();
    console.log('Response body:', body.slice(0, 500));
  } catch (err) {
    console.error('Error fetching goapi:', err);
  }
}

async function run() {
  await testZapi();
  await testGoApi();
}

run();
