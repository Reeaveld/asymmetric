// ============================================================================
// SQLite Database Connection & Migration Layer
// Uses better-sqlite3 for synchronous, high-performance access
// ============================================================================

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DB_PATH = process.env.DATABASE_PATH || './data/issi_analyzer.db';

let _db: Database.Database | null = null;

/**
 * Get or create the SQLite database connection.
 * Ensures the data directory exists and runs migrations on first connect.
 */
export function getDb(): Database.Database {
  if (_db) return _db;

  // Ensure data directory exists
  const dbDir = path.dirname(path.resolve(DB_PATH));
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  _db = new Database(path.resolve(DB_PATH));

  // Enable WAL mode for better concurrent read performance
  _db.pragma('journal_mode = WAL');
  _db.pragma('synchronous = NORMAL');
  _db.pragma('foreign_keys = ON');
  _db.pragma('cache_size = -64000'); // 64MB cache

  // Run schema migration
  runMigrations(_db);

  return _db;
}

/**
 * Run database migrations (schema.sql)
 */
function runMigrations(db: Database.Database): void {
  const schemaPath = path.resolve(__dirname, 'schema.sql');

  if (!fs.existsSync(schemaPath)) {
    // During build time, try relative path from project root
    const altPath = path.resolve(process.cwd(), 'src/lib/db/schema.sql');
    if (fs.existsSync(altPath)) {
      const schema = fs.readFileSync(altPath, 'utf-8');
      db.exec(schema);
      console.log('[DB] Schema migration applied from', altPath);
      return;
    }
    console.warn('[DB] schema.sql not found at', schemaPath, 'or', altPath);
    return;
  }

  const schema = fs.readFileSync(schemaPath, 'utf-8');
  db.exec(schema);
  console.log('[DB] Schema migration applied');

  // Dynamic migrations: Add columns to financial_data if they don't exist
  const columnsToAdd = [
    { name: 'operating_cash_flow', type: 'REAL' },
    { name: 'free_cash_flow', type: 'REAL' },
    { name: 'ebitda', type: 'REAL' },
    { name: 'current_ratio', type: 'REAL' },
    { name: 'dividend_yield', type: 'REAL' },
    { name: 'payout_ratio', type: 'REAL' }
  ];

  for (const col of columnsToAdd) {
    try {
      db.exec(`ALTER TABLE financial_data ADD COLUMN ${col.name} ${col.type}`);
      console.log(`[DB] Migration: Added column ${col.name} to financial_data`);
    } catch {
      // Column probably already exists, ignore
    }
  }
}

/**
 * Close the database connection
 */
export function closeDb(): void {
  if (_db) {
    _db.close();
    _db = null;
    console.log('[DB] Connection closed');
  }
}

// --- Prepared Statement Helpers ---

/**
 * Upsert a stock daily record
 */
export function upsertStockDaily(db: Database.Database) {
  return db.prepare(`
    INSERT INTO stock_daily (
      stock_code, date, open, high, low, close, volume, value, frequency,
      previous, change_val,
      foreign_buy_shares, foreign_sell_shares, net_foreign_shares,
      foreign_buy_value, foreign_sell_value, net_foreign_value,
      listed_shares, source
    ) VALUES (
      @stock_code, @date, @open, @high, @low, @close, @volume, @value, @frequency,
      @previous, @change_val,
      @foreign_buy_shares, @foreign_sell_shares, @net_foreign_shares,
      @foreign_buy_value, @foreign_sell_value, @net_foreign_value,
      @listed_shares, @source
    ) ON CONFLICT(stock_code, date) DO UPDATE SET
      open = excluded.open,
      high = excluded.high,
      low = excluded.low,
      close = excluded.close,
      volume = excluded.volume,
      value = excluded.value,
      frequency = excluded.frequency,
      previous = excluded.previous,
      change_val = excluded.change_val,
      foreign_buy_shares = excluded.foreign_buy_shares,
      foreign_sell_shares = excluded.foreign_sell_shares,
      net_foreign_shares = excluded.net_foreign_shares,
      foreign_buy_value = excluded.foreign_buy_value,
      foreign_sell_value = excluded.foreign_sell_value,
      net_foreign_value = excluded.net_foreign_value,
      listed_shares = excluded.listed_shares,
      source = excluded.source,
      fetched_at = datetime('now')
  `);
}

/**
 * Upsert ISSI constituent
 */
export function upsertIssiConstituent(db: Database.Database) {
  return db.prepare(`
    INSERT INTO issi_constituents (
      stock_code, stock_name, index_code, date_added, issi_period, is_active, last_verified, source
    ) VALUES (
      @stock_code, @stock_name, @index_code, @date_added, @issi_period, @is_active, @last_verified, @source
    ) ON CONFLICT(stock_code, issi_period) DO UPDATE SET
      stock_name = excluded.stock_name,
      is_active = excluded.is_active,
      last_verified = excluded.last_verified,
      source = excluded.source
  `);
}

/**
 * Upsert foreign flow daily
 */
export function upsertForeignFlow(db: Database.Database) {
  return db.prepare(`
    INSERT INTO foreign_flow_daily (
      stock_code, date, close, volume, value,
      foreign_buy_shares, foreign_sell_shares, net_foreign_shares, source
    ) VALUES (
      @stock_code, @date, @close, @volume, @value,
      @foreign_buy_shares, @foreign_sell_shares, @net_foreign_shares, @source
    ) ON CONFLICT(stock_code, date) DO UPDATE SET
      close = excluded.close,
      volume = excluded.volume,
      value = excluded.value,
      foreign_buy_shares = excluded.foreign_buy_shares,
      foreign_sell_shares = excluded.foreign_sell_shares,
      net_foreign_shares = excluded.net_foreign_shares,
      source = excluded.source,
      fetched_at = datetime('now')
  `);
}

/**
 * Upsert broker mapping
 */
export function upsertBrokerMapping(db: Database.Database) {
  return db.prepare(`
    INSERT INTO broker_mapping (broker_code, broker_name, category, is_manual_override, notes)
    VALUES (@broker_code, @broker_name, @category, @is_manual_override, @notes)
    ON CONFLICT(broker_code) DO UPDATE SET
      broker_name = CASE WHEN excluded.is_manual_override = 0 AND broker_mapping.is_manual_override = 1
                        THEN broker_mapping.broker_name
                        ELSE excluded.broker_name END,
      category = CASE WHEN excluded.is_manual_override = 0 AND broker_mapping.is_manual_override = 1
                      THEN broker_mapping.category
                      ELSE excluded.category END,
      is_manual_override = CASE WHEN excluded.is_manual_override = 1 THEN 1 ELSE broker_mapping.is_manual_override END,
      notes = COALESCE(excluded.notes, broker_mapping.notes),
      last_updated = datetime('now')
  `);
}

/**
 * Upsert asymmetric score
 */
export function upsertAsymmetricScore(db: Database.Database) {
  return db.prepare(`
    INSERT INTO asymmetric_scores (
      stock_code, stock_name, date, score,
      target_upside_pct, estimated_downside_pct, confidence_weight,
      fundamental_score, bandarmology_score, technical_score,
      sharia_status, sharia_last_verified,
      explanation, top_factors_json, limitations_json, data_sources_json,
      upside_sources_json, downside_sources_json,
      threshold_used, meets_threshold
    ) VALUES (
      @stock_code, @stock_name, @date, @score,
      @target_upside_pct, @estimated_downside_pct, @confidence_weight,
      @fundamental_score, @bandarmology_score, @technical_score,
      @sharia_status, @sharia_last_verified,
      @explanation, @top_factors_json, @limitations_json, @data_sources_json,
      @upside_sources_json, @downside_sources_json,
      @threshold_used, @meets_threshold
    ) ON CONFLICT(stock_code, date) DO UPDATE SET
      stock_name = excluded.stock_name,
      score = excluded.score,
      target_upside_pct = excluded.target_upside_pct,
      estimated_downside_pct = excluded.estimated_downside_pct,
      confidence_weight = excluded.confidence_weight,
      fundamental_score = excluded.fundamental_score,
      bandarmology_score = excluded.bandarmology_score,
      technical_score = excluded.technical_score,
      sharia_status = excluded.sharia_status,
      sharia_last_verified = excluded.sharia_last_verified,
      explanation = excluded.explanation,
      top_factors_json = excluded.top_factors_json,
      limitations_json = excluded.limitations_json,
      data_sources_json = excluded.data_sources_json,
      upside_sources_json = excluded.upside_sources_json,
      downside_sources_json = excluded.downside_sources_json,
      threshold_used = excluded.threshold_used,
      meets_threshold = excluded.meets_threshold,
      computed_at = datetime('now')
  `);
}

// --- Query Helpers ---

/**
 * Get active ISSI constituents
 */
export function getActiveIssiStocks(db: Database.Database): { stock_code: string; stock_name: string }[] {
  return db.prepare(`
    SELECT stock_code, stock_name FROM issi_constituents
    WHERE is_active = 1
    ORDER BY stock_code
  `).all() as { stock_code: string; stock_name: string }[];
}

/**
 * Get stock daily data for a code within date range
 */
export function getStockDailyData(
  db: Database.Database,
  code: string,
  fromDate?: string,
  toDate?: string
): Record<string, unknown>[] {
  let sql = 'SELECT * FROM stock_daily WHERE stock_code = ?';
  const params: unknown[] = [code];

  if (fromDate) {
    sql += ' AND date >= ?';
    params.push(fromDate);
  }
  if (toDate) {
    sql += ' AND date <= ?';
    params.push(toDate);
  }

  sql += ' ORDER BY date ASC';
  return db.prepare(sql).all(...params) as Record<string, unknown>[];
}

/**
 * Get latest date in stock_daily for a given code
 */
export function getLatestStockDate(db: Database.Database, code: string): string | null {
  const row = db.prepare(
    "SELECT MAX(date) as max_date FROM stock_daily WHERE stock_code = ? AND source != 'seeder'"
  ).get(code) as { max_date: string | null } | undefined;
  return row?.max_date || null;
}

/**
 * Get watchlist: asymmetric scores that meet threshold, ordered by score desc
 */
export function getWatchlist(
  db: Database.Database,
  threshold: number,
  date?: string,
  limit: number = 50
): Record<string, unknown>[] {
  const targetDate = date || db.prepare(
    'SELECT MAX(date) as d FROM asymmetric_scores'
  ).get() as { d: string } | undefined;

  if (!targetDate) return [];

  return db.prepare(`
    SELECT * FROM asymmetric_scores
    WHERE date = ? AND score >= ?
    ORDER BY score DESC
    LIMIT ?
  `).all(typeof targetDate === 'string' ? targetDate : (targetDate as { d: string }).d, threshold, limit) as Record<string, unknown>[];
}

/**
 * Get app config value
 */
export function getConfig(db: Database.Database, key: string): string | null {
  const row = db.prepare(
    'SELECT value FROM app_config WHERE key = ?'
  ).get(key) as { value: string } | undefined;
  return row?.value || null;
}

/**
 * Set app config value
 */
export function setConfig(db: Database.Database, key: string, value: string): void {
  db.prepare(`
    INSERT INTO app_config (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `).run(key, value);
}

// --- Narrative Intelligence Helpers ---

/**
 * Upsert a news article (deduplicated by URL)
 */
export function upsertNewsArticle(db: Database.Database) {
  return db.prepare(`
    INSERT INTO news_articles (
      title, source, url, published_at, snippet, stock_codes_json, category
    ) VALUES (
      @title, @source, @url, @published_at, @snippet, @stock_codes_json, @category
    ) ON CONFLICT(url) DO UPDATE SET
      title = excluded.title,
      snippet = excluded.snippet,
      stock_codes_json = excluded.stock_codes_json,
      category = excluded.category,
      fetched_at = datetime('now')
  `);
}

/**
 * Upsert narrative analysis result
 */
export function upsertNarrativeAnalysis(db: Database.Database) {
  return db.prepare(`
    INSERT INTO narrative_analysis (
      stock_code, date, stock_name, narrative_strength, narrative_summary,
      narrative_direction, catalysts_json, sources_json,
      narrative_age, cross_source_confirmation, llm_model
    ) VALUES (
      @stock_code, @date, @stock_name, @narrative_strength, @narrative_summary,
      @narrative_direction, @catalysts_json, @sources_json,
      @narrative_age, @cross_source_confirmation, @llm_model
    ) ON CONFLICT(stock_code, date) DO UPDATE SET
      stock_name = excluded.stock_name,
      narrative_strength = excluded.narrative_strength,
      narrative_summary = excluded.narrative_summary,
      narrative_direction = excluded.narrative_direction,
      catalysts_json = excluded.catalysts_json,
      sources_json = excluded.sources_json,
      narrative_age = excluded.narrative_age,
      cross_source_confirmation = excluded.cross_source_confirmation,
      llm_model = excluded.llm_model,
      analyzed_at = datetime('now')
  `);
}

/**
 * Get recent news articles that mention a specific stock code (within N days)
 */
export function getRecentNewsByStock(
  db: Database.Database,
  stockCode: string,
  days: number = 14
): Record<string, unknown>[] {
  return db.prepare(`
    SELECT * FROM news_articles
    WHERE stock_codes_json LIKE ?
      AND published_at >= datetime('now', ?)
    ORDER BY published_at DESC
  `).all(`%"${stockCode}"%`, `-${days} days`) as Record<string, unknown>[];
}

/**
 * Get all recent news articles (within N days)
 */
export function getAllRecentNews(
  db: Database.Database,
  days: number = 14
): Record<string, unknown>[] {
  return db.prepare(`
    SELECT * FROM news_articles
    WHERE published_at >= datetime('now', ?)
    ORDER BY published_at DESC
  `).all(`-${days} days`) as Record<string, unknown>[];
}

/**
 * Get top narrative stocks ordered by narrative strength.
 * STRICTLY INNER JOINs with active DES constituents table to block non-sharia entities.
 */
export function getTopNarrativeStocks(
  db: Database.Database,
  date?: string,
  limit: number = 20
): Record<string, unknown>[] {
  const targetDate = date || (db.prepare(
    'SELECT MAX(date) as d FROM narrative_analysis'
  ).get() as { d: string } | undefined)?.d;

  if (!targetDate) return [];

  return db.prepare(`
    SELECT n.* FROM narrative_analysis n
    INNER JOIN issi_constituents i ON n.stock_code = i.stock_code AND i.is_active = 1
    WHERE n.date = ?
    ORDER BY n.narrative_strength DESC
    LIMIT ?
  `).all(targetDate, limit) as Record<string, unknown>[];
}

/**
 * Get narrative analysis for a specific stock (validated against active ISSI)
 */
export function getNarrativeByStock(
  db: Database.Database,
  stockCode: string,
  limit: number = 7
): Record<string, unknown>[] {
  return db.prepare(`
    SELECT n.* FROM narrative_analysis n
    INNER JOIN issi_constituents i ON n.stock_code = i.stock_code AND i.is_active = 1
    WHERE n.stock_code = ?
    ORDER BY n.date DESC
    LIMIT ?
  `).all(stockCode, limit) as Record<string, unknown>[];
}

/**
 * Get unique stock codes that have recent news (strictly validated against active DES whitelist)
 */
export function getStocksWithRecentNews(
  db: Database.Database,
  days: number = 14
): string[] {
  const rows = db.prepare(`
    SELECT DISTINCT stock_codes_json FROM news_articles
    WHERE published_at >= datetime('now', ?)
  `).all(`-${days} days`) as { stock_codes_json: string }[];

  const activeRows = db.prepare(`
    SELECT stock_code FROM issi_constituents WHERE is_active = 1
  `).all() as { stock_code: string }[];
  const activeSet = new Set(activeRows.map(r => r.stock_code.toUpperCase()));

  const codeSet = new Set<string>();
  for (const row of rows) {
    try {
      const codes = JSON.parse(row.stock_codes_json || '[]') as string[];
      codes.forEach(c => {
        const upper = c.toUpperCase();
        if (activeSet.has(upper)) {
          codeSet.add(upper);
        }
      });
    } catch {
      // skip malformed JSON
    }
  }
  return Array.from(codeSet).sort();
}

/**
 * Ensure narrative tables exist (handles ALTER TABLE gracefully)
 */
export function ensureNarrativeTables(db: Database.Database): void {
  // Try to add narrative_strength column to asymmetric_scores if it doesn't exist
  try {
    db.prepare('SELECT narrative_strength FROM asymmetric_scores LIMIT 0').get();
  } catch {
    try {
      db.exec('ALTER TABLE asymmetric_scores ADD COLUMN narrative_strength REAL');
      console.log('[DB] Added narrative_strength column to asymmetric_scores');
    } catch {
      // Column might already exist
    }
  }

  // Ensure narrative_analysis table narrative_strength permits NULL when LLM fails
  try {
    const tableInfo = db.prepare("PRAGMA table_info(narrative_analysis)").all() as { name: string; notnull: number }[];
    const nsCol = tableInfo.find(c => c.name === 'narrative_strength');
    if (nsCol && nsCol.notnull === 1) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS narrative_analysis_new (
          stock_code TEXT NOT NULL,
          date TEXT NOT NULL,
          stock_name TEXT,
          narrative_strength REAL,
          narrative_summary TEXT NOT NULL,
          narrative_direction TEXT CHECK(narrative_direction IN ('bullish', 'bearish', 'mixed', 'neutral')),
          catalysts_json TEXT,
          sources_json TEXT,
          narrative_age TEXT CHECK(narrative_age IN ('breaking', 'fresh', 'recent', 'aging', 'stale')),
          cross_source_confirmation REAL DEFAULT 0,
          llm_model TEXT,
          analyzed_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (stock_code, date)
        );
        INSERT OR IGNORE INTO narrative_analysis_new SELECT * FROM narrative_analysis;
        DROP TABLE narrative_analysis;
        ALTER TABLE narrative_analysis_new RENAME TO narrative_analysis;
      `);
      console.log('[DB] Migrated narrative_analysis table schema to allow NULL narrative_strength');
    }
  } catch {
    // Ignore migration error if table doesn't exist yet
  }
}
