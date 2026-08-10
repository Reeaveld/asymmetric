const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.resolve('data/issi_analyzer.db');
const db = new Database(dbPath);

console.log('--- FINANCIAL DATA COUNTS BY SOURCE ---');
try {
  const counts = db.prepare(`
    SELECT source_file, COUNT(*) as cnt
    FROM financial_data
    GROUP BY source_file
  `).all();
  console.log(JSON.stringify(counts, null, 2));
} catch (e) {
  console.error(e.message);
}

console.log('\n--- TOTAL FINANCIAL RECORDS ---');
try {
  const total = db.prepare('SELECT COUNT(*) as c FROM financial_data').get();
  console.log('Total financial records:', total.c);
} catch (e) {
  console.error(e.message);
}
