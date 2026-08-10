const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.resolve('data/issi_analyzer.db');
const db = new Database(dbPath);

console.log('--- BBCA FINANCIAL DATA ---');
try {
  const fin = db.prepare('SELECT * FROM financial_data WHERE stock_code = ?').all('BBCA');
  console.log(JSON.stringify(fin, null, 2));
} catch (e) {
  console.error(e.message);
}
