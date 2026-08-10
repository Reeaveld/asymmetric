-- ============================================================================
-- ISSI Asymmetric Bet Analyzer — SQLite Database Schema
-- ============================================================================

-- ISSI Universe (constituent list)
CREATE TABLE IF NOT EXISTS issi_constituents (
  stock_code TEXT NOT NULL,
  stock_name TEXT NOT NULL,
  index_code TEXT NOT NULL DEFAULT 'ISSI',
  date_added TEXT NOT NULL,
  date_removed TEXT,
  issi_period TEXT NOT NULL,  -- e.g., "Mei 2026", "November 2025"
  is_active INTEGER NOT NULL DEFAULT 1,
  last_verified TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'goapi',
  PRIMARY KEY (stock_code, issi_period)
);

CREATE INDEX IF NOT EXISTS idx_issi_active ON issi_constituents(is_active);

-- Stock Daily OHLCV + Foreign Flow
CREATE TABLE IF NOT EXISTS stock_daily (
  stock_code TEXT NOT NULL,
  date TEXT NOT NULL,
  open REAL,
  high REAL,
  low REAL,
  close REAL NOT NULL,
  volume INTEGER,
  value REAL,
  frequency INTEGER,
  previous REAL,
  change_val REAL,
  foreign_buy_shares INTEGER DEFAULT 0,
  foreign_sell_shares INTEGER DEFAULT 0,
  net_foreign_shares INTEGER DEFAULT 0,
  foreign_buy_value REAL DEFAULT 0,
  foreign_sell_value REAL DEFAULT 0,
  net_foreign_value REAL DEFAULT 0,
  listed_shares INTEGER DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'zapi',
  fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (stock_code, date)
);

CREATE INDEX IF NOT EXISTS idx_stock_daily_date ON stock_daily(date);
CREATE INDEX IF NOT EXISTS idx_stock_daily_code ON stock_daily(stock_code);

-- Broker Summary (aggregate per broker per day)
CREATE TABLE IF NOT EXISTS broker_summary_daily (
  broker_code TEXT NOT NULL,
  broker_name TEXT,
  date TEXT NOT NULL,
  volume INTEGER,
  value REAL,
  frequency INTEGER,
  source TEXT NOT NULL DEFAULT 'zapi',
  fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (broker_code, date)
);

-- Foreign Flow per stock per day
CREATE TABLE IF NOT EXISTS foreign_flow_daily (
  stock_code TEXT NOT NULL,
  date TEXT NOT NULL,
  close REAL,
  volume INTEGER,
  value REAL,
  foreign_buy_shares INTEGER,
  foreign_sell_shares INTEGER,
  net_foreign_shares INTEGER,
  source TEXT NOT NULL DEFAULT 'zapi',
  fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (stock_code, date)
);

CREATE INDEX IF NOT EXISTS idx_foreign_flow_code ON foreign_flow_daily(stock_code);

-- Broker Code → Category Mapping (editable by user)
CREATE TABLE IF NOT EXISTS broker_mapping (
  broker_code TEXT PRIMARY KEY,
  broker_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN (
    'retail_digital', 'institution_local', 'institution_foreign',
    'crossing_custodian', 'unknown'
  )),
  is_manual_override INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  last_updated TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Company Profiles (cached)
CREATE TABLE IF NOT EXISTS company_profiles (
  stock_code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sector TEXT,
  sub_sector TEXT,
  industry TEXT,
  sub_industry TEXT,
  listing_board TEXT,
  listing_date TEXT,
  main_business TEXT,
  website TEXT,
  logo_url TEXT,
  shareholders_json TEXT,  -- JSON array
  dividends_json TEXT,     -- JSON array
  subsidiaries_json TEXT,  -- JSON array
  fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Parsed Financial Data (from XLSX reports)
CREATE TABLE IF NOT EXISTS financial_data (
  stock_code TEXT NOT NULL,
  year INTEGER NOT NULL,
  period TEXT NOT NULL,  -- 'tw1', 'tw2', 'tw3', 'audit'
  -- Balance Sheet
  total_assets REAL,
  total_liabilities REAL,
  total_equity REAL,
  interest_bearing_debt REAL,
  -- Income Statement
  revenue REAL,
  cost_of_revenue REAL,
  gross_profit REAL,
  operating_income REAL,
  net_income REAL,
  non_halal_income REAL,
  -- Per Share
  earnings_per_share REAL,
  book_value_per_share REAL,
  shares_outstanding INTEGER,
  -- Additional metrics from Yahoo quoteSummary
  operating_cash_flow REAL,
  free_cash_flow REAL,
  ebitda REAL,
  current_ratio REAL,
  dividend_yield REAL,
  payout_ratio REAL,
  -- Metadata
  parsed_at TEXT NOT NULL DEFAULT (datetime('now')),
  source_file TEXT,
  parse_confidence TEXT CHECK(parse_confidence IN ('high', 'medium', 'low', 'failed')),
  PRIMARY KEY (stock_code, year, period)
);

CREATE INDEX IF NOT EXISTS idx_financial_code ON financial_data(stock_code);

-- ML Scores (output of Python engine)
CREATE TABLE IF NOT EXISTS ml_scores (
  stock_code TEXT NOT NULL,
  date TEXT NOT NULL,
  score_type TEXT NOT NULL,  -- 'technical', 'fundamental', 'bandarmology'
  overall_score REAL NOT NULL,
  sub_scores_json TEXT,  -- JSON breakdown
  signals_json TEXT,     -- JSON array of signals
  computed_at TEXT NOT NULL DEFAULT (datetime('now')),
  model_version TEXT,
  PRIMARY KEY (stock_code, date, score_type)
);

-- Asymmetric Scores (final output)
CREATE TABLE IF NOT EXISTS asymmetric_scores (
  stock_code TEXT NOT NULL,
  stock_name TEXT,
  date TEXT NOT NULL,
  score REAL NOT NULL,
  target_upside_pct REAL,
  estimated_downside_pct REAL,
  confidence_weight REAL,
  -- Sub-scores
  fundamental_score REAL,
  bandarmology_score REAL,
  technical_score REAL,
  -- Sharia
  sharia_status TEXT,
  sharia_last_verified TEXT,
  -- Explainability
  explanation TEXT,
  top_factors_json TEXT,
  limitations_json TEXT,
  data_sources_json TEXT,
  -- Breakdown
  upside_sources_json TEXT,
  downside_sources_json TEXT,
  -- Config
  threshold_used REAL,
  meets_threshold INTEGER,
  -- Metadata
  computed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (stock_code, date)
);

CREATE INDEX IF NOT EXISTS idx_asymmetric_date ON asymmetric_scores(date);
CREATE INDEX IF NOT EXISTS idx_asymmetric_score ON asymmetric_scores(score DESC);
CREATE INDEX IF NOT EXISTS idx_asymmetric_threshold ON asymmetric_scores(meets_threshold, score DESC);

-- Data Source Audit Log
CREATE TABLE IF NOT EXISTS data_source_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TEXT NOT NULL DEFAULT (datetime('now')),
  source TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('success', 'error', 'fallback')),
  response_time_ms INTEGER,
  error_message TEXT,
  records_returned INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_dslog_timestamp ON data_source_log(timestamp DESC);

-- App Configuration (key-value store)
CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Insert default config
INSERT OR IGNORE INTO app_config (key, value) VALUES 
  ('asymmetric_threshold', '3.0'),
  ('data_refresh_interval_ms', '300000'),
  ('issi_last_updated', ''),
  ('last_full_sync', '');

-- ============================================================================
-- Narrative Intelligence Tables
-- ============================================================================

-- News Articles (collected from RSS feeds and API sources)
CREATE TABLE IF NOT EXISTS news_articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  source TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  published_at TEXT NOT NULL,
  snippet TEXT,
  stock_codes_json TEXT,  -- JSON array of stock codes mentioned
  category TEXT CHECK(category IN (
    'corporate_action', 'earnings', 'management', 'macro', 'sector', 'regulatory', 'other'
  )),
  fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_news_published ON news_articles(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_source ON news_articles(source);

-- Narrative Analysis Results (LLM output per stock per day)
CREATE TABLE IF NOT EXISTS narrative_analysis (
  stock_code TEXT NOT NULL,
  date TEXT NOT NULL,
  stock_name TEXT,
  narrative_strength REAL,
  narrative_summary TEXT NOT NULL,
  narrative_direction TEXT CHECK(narrative_direction IN ('bullish', 'bearish', 'mixed', 'neutral')),
  catalysts_json TEXT,     -- JSON array of NarrativeCatalyst objects
  sources_json TEXT,       -- JSON array of NarrativeSource objects
  narrative_age TEXT CHECK(narrative_age IN ('breaking', 'fresh', 'recent', 'aging', 'stale')),
  cross_source_confirmation REAL DEFAULT 0,
  llm_model TEXT,
  analyzed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (stock_code, date)
);

CREATE INDEX IF NOT EXISTS idx_narrative_strength ON narrative_analysis(narrative_strength DESC);
CREATE INDEX IF NOT EXISTS idx_narrative_date ON narrative_analysis(date DESC);
CREATE INDEX IF NOT EXISTS idx_narrative_age ON narrative_analysis(narrative_age);

-- ============================================================================
-- Automated Price Validation & Source Reliability Metrics Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS price_validation_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stock_code TEXT NOT NULL,
  date TEXT NOT NULL,
  source TEXT NOT NULL,
  close_price REAL NOT NULL,
  previous_price REAL,
  change_pct REAL,
  status TEXT CHECK(status IN ('verified', 'single_source_valid', 'anomaly_rejected', 'all_sources_failed')),
  reconciliation_method TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_price_val_code ON price_validation_logs(stock_code);
CREATE INDEX IF NOT EXISTS idx_price_val_status ON price_validation_logs(status);

CREATE TABLE IF NOT EXISTS data_source_metrics (
  source_name TEXT PRIMARY KEY,
  total_fetches INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  anomaly_count INTEGER NOT NULL DEFAULT 0,
  last_success TEXT,
  last_updated TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Stock-Specific Broker Summary (per stock per broker per day)
CREATE TABLE IF NOT EXISTS stock_broker_summary (
  stock_code TEXT NOT NULL,
  date TEXT NOT NULL,
  broker_code TEXT NOT NULL,
  buy_volume INTEGER DEFAULT 0,
  buy_value REAL DEFAULT 0,
  buy_frequency INTEGER DEFAULT 0,
  sell_volume INTEGER DEFAULT 0,
  sell_value REAL DEFAULT 0,
  sell_frequency INTEGER DEFAULT 0,
  net_volume INTEGER DEFAULT 0,
  net_value REAL DEFAULT 0,
  source TEXT NOT NULL,
  fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (stock_code, date, broker_code)
);

CREATE INDEX IF NOT EXISTS idx_stock_broker_code ON stock_broker_summary(stock_code);
CREATE INDEX IF NOT EXISTS idx_stock_broker_date ON stock_broker_summary(date);


