const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.resolve('data/issi_analyzer.db');
const db = new Database(dbPath);

console.log('--- STOCK DAILY RECORD COUNTS PER SYMBOL ---');
try {
  const counts = db.prepare(`
    SELECT stock_code, COUNT(*) as cnt, MIN(date) as min_date, MAX(date) as max_date, group_concat(distinct source) as sources
    FROM stock_daily
    GROUP BY stock_code
    ORDER BY cnt DESC
    LIMIT 20
  `).all();
  console.log(JSON.stringify(counts, null, 2));
} catch (e) {
  console.error(e.message);
}

console.log('\n--- TOTAL STOCK DAILY RECORDS BY SOURCE ---');
try {
  const sources = db.prepare(`
    SELECT source, COUNT(*) as cnt
    FROM stock_daily
    GROUP BY source
  `).all();
  console.log(JSON.stringify(sources, null, 2));
} catch (e) {
  console.error(e.message);
}
