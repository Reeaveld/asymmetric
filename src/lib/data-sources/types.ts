// ============================================================================
// ISSI Asymmetric Bet Analyzer — Core Data Types
// All data models used across the application
// ============================================================================

// --- Stock & Market Data ---

export interface StockSummary {
  stockCode: string;
  stockName: string;
  date: string;
  openPrice: number;
  high: number;
  low: number;
  close: number;
  previous: number;
  change: number;
  volume: number;
  value: number;
  frequency: number;
  foreignBuy: number;
  foreignSell: number;
  listedShares: number;
}

export interface StockHistoryItem {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  value: number;
  frequency: number;
  previous: number;
  change: number;
  foreignBuyShares: number;
  foreignSellShares: number;
  netForeignShares: number;
  foreignBuyValue: number;
  foreignSellValue: number;
  netForeignValue: number;
  listedShares: number;
}

export interface StockHistory {
  code: string;
  name: string;
  from: string;
  to: string;
  count: number;
  items: StockHistoryItem[];
}

// --- Index Data ---

export interface IndexSummary {
  indexCode: string;
  date: string;
  close: number;
  previous: number;
  change: number;
  highest: number;
  lowest: number;
  volume: number;
  value: number;
  frequency: number;
  marketCapital: number;
  numberOfStock: number;
}

export interface IndexConstituent {
  stockCode: string;
  stockName: string;
  indexCode: string;
  lastUpdated: string;
}

// --- Broker & Bandarmology Data ---

export interface BrokerSummary {
  date: string;
  brokerCode: string;
  brokerName: string;
  volume: number;
  value: number;
  frequency: number;
  buyVolume?: number;
  buyValue?: number;
  buyFrequency?: number;
  sellVolume?: number;
  sellValue?: number;
  sellFrequency?: number;
  netVolume?: number;
  netValue?: number;
}

export interface ForeignFlow {
  date: string;
  code: string;
  name: string;
  close: number;
  volume: number;
  value: number;
  foreignBuyShares: number;
  foreignSellShares: number;
  netForeignShares: number;
}

export type BrokerCategory =
  | 'retail_digital'
  | 'institution_local'
  | 'institution_foreign'
  | 'crossing_custodian'
  | 'unknown';

export interface BrokerMapping {
  brokerCode: string;
  brokerName: string;
  category: BrokerCategory;
  isManualOverride: boolean;
  lastUpdated: string;
}

// --- Company & Fundamental Data ---

export interface CompanyProfile {
  code: string;
  name: string;
  sector: string;
  subSector: string;
  industry: string;
  subIndustry: string;
  listingBoard: string;
  listingDate: string;
  mainBusiness: string;
  website: string;
  address: string;
  phone: string;
  email: string;
  logo: string;
  shareholders: CompanyShareholder[];
  dividends: CompanyDividend[];
  subsidiaries: CompanySubsidiary[];
}

export interface CompanyShareholder {
  name: string;
  shares: number;
  sharePct: number;
  category: string;
}

export interface CompanyDividend {
  type: string;
  bookYear: string;
  cashPerShare: number;
  exDate: string;
  recordDate: string;
  paymentDate: string;
}

export interface CompanySubsidiary {
  name: string;
  business: string;
  location: string;
  ownershipPct: number;
  totalAssets: number;
}

export interface FinancialReportLink {
  code: string;
  name: string;
  year: number;
  period: 'tw1' | 'tw2' | 'tw3' | 'audit';
  attachments: {
    fileName: string;
    filePath: string;
    fileType: string;
    fileSize: number;
  }[];
}

export interface ParsedFinancialData {
  code: string;
  year: number;
  period: string;
  // Balance Sheet
  totalAssets: number | null;
  totalLiabilities: number | null;
  totalEquity: number | null;
  interestBearingDebt: number | null;
  // Income Statement
  revenue: number | null;
  costOfRevenue: number | null;
  grossProfit: number | null;
  operatingIncome: number | null;
  netIncome: number | null;
  nonHalalIncome: number | null;
  // Derived Ratios (computed, not from source directly)
  earningsPerShare: number | null;
  bookValuePerShare: number | null;
  sharesOutstanding: number | null;
  // Additional fields from Yahoo quoteSummary
  operatingCashFlow?: number | null;
  freeCashFlow?: number | null;
  ebitda?: number | null;
  currentRatio?: number | null;
  dividendYield?: number | null;
  payoutRatio?: number | null;
  // Metadata
  parsedAt: string;
  sourceFile: string;
  parseConfidence: 'high' | 'medium' | 'low' | 'failed';
}

// --- Computed Ratios & Scores ---

export interface FundamentalRatios {
  code: string;
  date: string;
  // Valuation
  pbv: number | null;
  per: number | null;
  pbvBand: {
    mean: number;
    plus1SD: number;
    plus2SD: number;
    minus1SD: number;
    minus2SD: number;
    current: number;
    dataPoints: number;
  } | null;
  perBand: {
    mean: number;
    plus1SD: number;
    plus2SD: number;
    minus1SD: number;
    minus2SD: number;
    current: number;
    dataPoints: number;
  } | null;
  // Profitability
  roe: number | null;
  roa: number | null;
  netProfitMargin: number | null;
  roeTrend: TrendData | null;
  roaTrend: TrendData | null;
  npmTrend: TrendData | null;
  // Leverage
  der: number | null;
  interestBearingDebtToAssets: number | null;
  // Growth
  revenueGrowthYoY: number | null;
  earningsGrowthYoY: number | null;
  revenueCAGR3Y: number | null;
  earningsCAGR3Y: number | null;
  // Dividend
  dividendYield: number | null;
  payoutRatio: number | null;
  // Quality
  piotroskiFScore: number | null;
}

export interface TrendData {
  current: number;
  previous: number;
  yoyChange: number;
  qoqChange: number | null;
  direction: 'improving' | 'declining' | 'stable';
}

// --- Sharia Compliance ---

export type ShariaStatus = 'COMPLIANT' | 'NON_COMPLIANT' | 'DATA_UNAVAILABLE';

export interface ShariaValidation {
  code: string;
  status: ShariaStatus;
  lastVerifiedDate: string;
  issiPeriod: string;
  inIssiList: boolean;
  debtRatio: number | null;
  debtRatioCompliant: boolean | null;
  nonHalalRatio: number | null;
  nonHalalRatioCompliant: boolean | null;
  failureReasons: string[];
}

// --- ML Scores ---

export interface TechnicalScore {
  code: string;
  date: string;
  overallScore: number; // 0-100
  trendScore: number;
  momentumScore: number;
  volatilityScore: number;
  volumeScore: number;
  signals: TechnicalSignal[];
}

export interface TechnicalSignal {
  name: string;
  value: string;
  interpretation: 'bullish' | 'bearish' | 'neutral';
  weight: number;
}

export interface BandarmologyScore {
  code: string;
  date: string;
  overallScore: number; // 0-100
  foreignFlowScore: number;
  institutionalActivityScore: number;
  signals: BandarmologySignal[];
}

export interface BandarmologySignal {
  type: 'hidden_accumulation' | 'hidden_distribution' | 'wash_trading' | 'foreign_inflow' | 'foreign_outflow';
  description: string;
  confidence: number;
  brokerCodes: string[];
  daysDetected: number;
}

export interface FundamentalScore {
  code: string;
  date: string;
  overallScore: number; // 0-100
  valuationScore: number;
  profitabilityScore: number;
  growthScore: number;
  qualityScore: number;
  leverageScore: number;
}

// --- Asymmetric Bet ---

export interface AsymmetricScore {
  code: string;
  name: string;
  date: string;
  score: number;
  targetUpsidePercent: number;
  estimatedDownsidePercent: number;
  confidenceWeight: number;
  // Breakdown
  upsideSources: {
    resistanceMajor: number | null;
    pbvMeanReversion: number | null;
    consensusTarget: number | null;
    selectedSource: string;
    selectedValue: number;
  };
  downsideSources: {
    supportStructural: number | null;
    stopLossATR: number | null;
    pbvMinus2SD: number | null;
    selectedSource: string;
    selectedValue: number;
  };
  // Sub-scores
  fundamentalScore: FundamentalScore;
  bandarmologyScore: BandarmologyScore;
  technicalScore: TechnicalScore;
  // Narrative Intelligence
  narrativeStrength: number | null;  // 0.0 – 1.0, from Narrative Intelligence module
  // Sharia
  shariaValidation: ShariaValidation;
  // Explainability
  explanation: string;
  topFactors: { factor: string; contribution: number; direction: 'positive' | 'negative' }[];
  limitations: string[];
  dataSources: string[];
  // Config
  thresholdUsed: number;
  meetsThreshold: boolean;
}

// --- Backtesting ---

export interface BacktestConfig {
  startDate: string;
  endDate: string;
  asymmetricThreshold: number;
  holdingPeriodDays: number;
  maxPositions: number;
}

export interface BacktestResult {
  config: BacktestConfig;
  summary: {
    totalTrades: number;
    winRate: number;
    avgReturn: number;
    avgRiskRewardRealized: number;
    maxDrawdown: number;
    sharpeRatio: number | null;
    profitFactor: number;
    totalReturn: number;
  };
  trades: BacktestTrade[];
  equityCurve: { date: string; value: number }[];
  periodicResults: {
    period: string;
    trades: number;
    winRate: number;
    return: number;
    notes: string;
  }[];
}

export interface BacktestTrade {
  code: string;
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  returnPercent: number;
  holdingDays: number;
  asymmetricScoreAtEntry: number;
  exitReason: 'target_hit' | 'stop_loss' | 'holding_period_expired' | 'signal_reversal';
}

// --- Data Source Adapter Interface ---

export interface DataSourceAdapter {
  name: string;
  isAvailable(): Promise<boolean>;

  // Market data
  getStockSummary(options?: { date?: string; code?: string; length?: number; start?: number }): Promise<StockSummary[]>;
  getStockHistory(code: string, options?: { from?: string; to?: string; length?: number }): Promise<StockHistory>;
  getIndexSummary(options?: { date?: string }): Promise<IndexSummary[]>;
  getIndexConstituents(indexCode: string): Promise<IndexConstituent[]>;

  // Broker / flow data
  getBrokerSummary(options?: { date?: string; code?: string; length?: number }): Promise<BrokerSummary[]>;
  getForeignFlow(options?: { date?: string; code?: string; sort?: string; length?: number }): Promise<ForeignFlow[]>;
  getExchangeMembers(options?: { code?: string; view?: string }): Promise<Record<string, unknown>>;

  // Company data
  getCompanyProfile(code: string): Promise<CompanyProfile>;
  getCompanies(options?: { code?: string; length?: number; start?: number }): Promise<Record<string, unknown>[]>;
  getFinancialReportLinks(year: number, options?: { period?: string; code?: string }): Promise<FinancialReportLink[]>;

  // Market activity
  getMarketActivity(type: 'suspend' | 'relisting' | 'uma'): Promise<Record<string, unknown>>;
}

// --- UI State ---

export interface WatchlistItem {
  code: string;
  name: string;
  sector: string;
  currentPrice: number;
  changePercent: number;
  volume: number;
  asymmetricScore: number;
  fundamentalScore: number;
  bandarmologyScore: number;
  technicalScore: number;
  shariaStatus: ShariaStatus;
  narrativeStrength: number | null;
  narrativeAge: NarrativeAge | null;
  lastUpdated: string;
}

export interface AppConfig {
  asymmetricThreshold: number;
  dataRefreshIntervalMs: number;
  pythonEngineUrl: string;
  activeDataSource: string;
}

// --- Data Source Logging ---

export interface DataSourceLog {
  id: number;
  timestamp: string;
  source: string;
  endpoint: string;
  status: 'success' | 'error' | 'fallback';
  responseTimeMs: number;
  errorMessage: string | null;
  recordsReturned: number;
}

// ============================================================================
// Narrative Intelligence Types
// ============================================================================

export interface NewsArticle {
  id?: number;
  title: string;
  source: string;             // e.g. "Bisnis.com", "CNBC Indonesia"
  url: string;
  publishedAt: string;        // ISO date string
  snippet: string;            // first ~200 chars of article body
  stockCodes: string[];       // emiten tickers mentioned in article
  category: NewsCategory;
}

export type NewsCategory =
  | 'corporate_action'
  | 'earnings'
  | 'management'
  | 'macro'
  | 'sector'
  | 'regulatory'
  | 'other';

export interface CorporateAction {
  stockCode: string;
  type: CorporateActionType;
  title: string;
  description: string;
  effectiveDate: string | null;
  source: string;
  sourceUrl: string;
  publishedAt: string;
}

export type CorporateActionType =
  | 'rights_issue'
  | 'buyback'
  | 'acquisition'
  | 'expansion'
  | 'dividend'
  | 'stock_split'
  | 'rups'
  | 'other';

export interface NarrativeAnalysis {
  code: string;
  name: string;
  date: string;
  narrativeStrength: number | null;     // 0.0 – 1.0, null if LLM failed
  narrativeSummary: string;             // 3-4 sentences max, with source citations
  narrativeDirection: NarrativeDirection | null;
  catalysts: NarrativeCatalyst[];
  sources: NarrativeSource[];
  narrativeAge: NarrativeAge;
  crossSourceConfirmation: number;      // 0.0 – 1.0
  llmModel: string;
  analyzedAt: string;
  llmFailed?: boolean;
}

export type NarrativeDirection = 'bullish' | 'bearish' | 'mixed' | 'neutral';

export interface NarrativeCatalyst {
  type: string;
  description: string;
  impact: 'high' | 'medium' | 'low';
  direction: 'positive' | 'negative' | 'neutral';
}

export interface NarrativeSource {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
}

/**
 * Narrative age classification:
 * - breaking: < 24 hours — highest asymmetric potential
 * - fresh: 1–3 days — still high potential
 * - recent: 3–7 days — moderate, market may be pricing in
 * - aging: 7–14 days — likely already priced in
 * - stale: > 14 days — fully priced in, low asymmetric value
 */
export type NarrativeAge = 'breaking' | 'fresh' | 'recent' | 'aging' | 'stale';
