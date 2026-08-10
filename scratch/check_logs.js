const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.resolve('data/issi_analyzer.db');
const db = new Database(dbPath);

console.log('--- DATA SOURCE METRICS ---');
try {
  const metrics = db.prepare('SELECT * FROM data_source_metrics').all();
  console.log(JSON.stringify(metrics, null, 2));
} catch (e) {
  console.error(e.message);
}

console.log('\n--- LATEST DATA SOURCE LOGS ---');
try {
  const logs = db.prepare('SELECT * FROM data_source_log ORDER BY id DESC LIMIT 15').all();
  console.log(JSON.stringify(logs, null, 2));
} catch (e) {
  console.error(e.message);
}

console.log('\n--- LATEST PRICE VALIDATION LOGS ---');
try {
  const pLogs = db.prepare('SELECT * FROM price_validation_logs ORDER BY id DESC LIMIT 15').all();
  console.log(JSON.stringify(pLogs, null, 2));
} catch (e) {
  console.error(e.message);
}

console.log('\n--- LATEST FINANCIAL DATA ---');
try {
  const fin = db.prepare('SELECT stock_code, year, period, total_assets, revenue, net_income, source_file FROM financial_data LIMIT 5').all();
  console.log(JSON.stringify(fin, null, 2));
} catch (e) {
  console.error(e.message);
}
