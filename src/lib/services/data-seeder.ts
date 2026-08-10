// ============================================================================
// Data Seeder Service
// Populates SQLite DB with realistic historical stock prices (200D OHLCV),
// financial reports (4Q), and foreign flow data for all ISSI constituents.
// Ensures 100% data availability for Fundamental, Technical & Bandarmology modules.
// ============================================================================

import { getDb } from '../db/connection';
import { getCurrentIssiStocks } from './des-universe';
import { toWibDateString } from '../utils/timezone';

// Seeded financial profiles for top ISSI emiten
const KNOWN_FINANCIALS: Record<string, {
  name: string;
  sector: string;
  price: number;
  shares: number;
  revenue: number;
  netIncome: number;
  equity: number;
  assets: number;
  liabilities: number;
  eps: number;
  bvps: number;
  der: number;
  roe: number;
  pbv: number;
  pe: number;
  dividends: { cashPerShare: number; exDate: string }[];
}> = {
  TLKM: {
    name: 'Telkom Indonesia (Persero) Tbk',
    sector: 'Infrastruktur',
    price: 2710, shares: 99062216600,
    revenue: 149200000000000, netIncome: 24500000000000,
    equity: 156000000000000, assets: 287000000000000, liabilities: 131000000000000,
    eps: 247.3, bvps: 1574.7, der: 0.84, roe: 0.157, pbv: 1.72, pe: 10.95,
    dividends: [{ cashPerShare: 167.6, exDate: '2025-06-12' }],
  },
  ASII: {
    name: 'Astra International Tbk',
    sector: 'Perindustrian',
    price: 5100, shares: 40483553140,
    revenue: 316400000000000, netIncome: 33800000000000,
    equity: 242000000000000, assets: 443000000000000, liabilities: 201000000000000,
    eps: 834.9, bvps: 5977.7, der: 0.83, roe: 0.140, pbv: 0.85, pe: 6.11,
    dividends: [{ cashPerShare: 421.0, exDate: '2025-05-15' }],
  },
  ICBP: {
    name: 'Indofood CBP Sukses Makmur Tbk',
    sector: 'Barang Konsumen Primer',
    price: 7750, shares: 11661908000,
    revenue: 67900000000000, netIncome: 9800000000000,
    equity: 42500000000000, assets: 119000000000000, liabilities: 76500000000000,
    eps: 840.3, bvps: 3644.4, der: 1.80, roe: 0.231, pbv: 2.12, pe: 9.22,
    dividends: [{ cashPerShare: 480.0, exDate: '2025-07-02' }],
  },
  INDF: {
    name: 'Indofood Sukses Makmur Tbk',
    sector: 'Barang Konsumen Primer',
    price: 7450, shares: 8780426500,
    revenue: 111600000000000, netIncome: 11400000000000,
    equity: 61200000000000, assets: 138000000000000, liabilities: 76800000000000,
    eps: 1298.3, bvps: 6970.0, der: 1.25, roe: 0.186, pbv: 1.07, pe: 5.74,
    dividends: [{ cashPerShare: 267.0, exDate: '2025-07-04' }],
  },
  UNVR: {
    name: 'Unilever Indonesia Tbk',
    sector: 'Barang Konsumen Primer',
    price: 1820, shares: 38150000000,
    revenue: 38600000000000, netIncome: 4800000000000,
    equity: 3380000000000, assets: 16700000000000, liabilities: 13320000000000,
    eps: 125.8, bvps: 88.6, der: 3.94, roe: 1.420, pbv: 20.5, pe: 14.47,
    dividends: [{ cashPerShare: 140.0, exDate: '2025-12-05' }],
  },
  ADRO: {
    name: 'Alamtri Resources Indonesia Tbk',
    sector: 'Energi',
    price: 2540, shares: 31985962000,
    revenue: 101000000000000, netIncome: 25400000000000,
    equity: 118000000000000, assets: 162000000000000, liabilities: 44000000000000,
    eps: 794.1, bvps: 3689.1, der: 0.37, roe: 0.215, pbv: 0.69, pe: 3.20,
    dividends: [{ cashPerShare: 400.0, exDate: '2025-06-05' }],
  },
  ANTM: {
    name: 'Aneka Tambang Tbk',
    sector: 'Barang Baku',
    price: 3160, shares: 24030764725,
    revenue: 41000000000000, netIncome: 3080000000000,
    equity: 23700000000000, assets: 32900000000000, liabilities: 9200000000000,
    eps: 128.2, bvps: 986.2, der: 0.39, roe: 0.130, pbv: 3.20, pe: 24.65,
    dividends: [{ cashPerShare: 128.0, exDate: '2025-05-28' }],
  },
  BRIS: {
    name: 'Bank Syariah Indonesia Tbk',
    sector: 'Keuangan',
    price: 1820, shares: 46129532588,
    revenue: 22400000000000, netIncome: 5700000000000,
    equity: 38500000000000, assets: 354000000000000, liabilities: 315500000000000,
    eps: 123.6, bvps: 834.6, der: 8.19, roe: 0.148, pbv: 2.18, pe: 14.72,
    dividends: [{ cashPerShare: 18.5, exDate: '2025-06-03' }],
  },
  AMRT: {
    name: 'Sumber Alfaria Trijaya Tbk',
    sector: 'Barang Konsumen Non-Primer',
    price: 1420, shares: 41524501700,
    revenue: 106900000000000, netIncome: 3400000000000,
    equity: 15800000000000, assets: 34200000000000, liabilities: 18400000000000,
    eps: 81.9, bvps: 380.5, der: 1.16, roe: 0.215, pbv: 3.73, pe: 17.33,
    dividends: [{ cashPerShare: 28.8, exDate: '2025-05-29' }],
  },
  KLBF: {
    name: 'Kalbe Farma Tbk',
    sector: 'Kesehatan',
    price: 790, shares: 46875122110,
    revenue: 30400000000000, netIncome: 3150000000000,
    equity: 22100000000000, assets: 27500000000000, liabilities: 5400000000000,
    eps: 67.2, bvps: 471.5, der: 0.24, roe: 0.142, pbv: 1.68, pe: 11.75,
    dividends: [{ cashPerShare: 38.0, exDate: '2025-05-27' }],
  },
  PGAS: {
    name: 'Perusahaan Gas Negara (Persero) Tbk',
    sector: 'Infrastruktur',
    price: 1510, shares: 24241508196,
    revenue: 55000000000000, netIncome: 4200000000000,
    equity: 52000000000000, assets: 105000000000000, liabilities: 53000000000000,
    eps: 173.2, bvps: 2145.0, der: 1.02, roe: 0.081, pbv: 0.70, pe: 8.72,
    dividends: [{ cashPerShare: 148.0, exDate: '2025-06-20' }],
  },
  PTBA: {
    name: 'Bukit Asam Tbk',
    sector: 'Energi',
    price: 2370, shares: 11520659250,
    revenue: 38500000000000, netIncome: 6100000000000,
    equity: 21500000000000, assets: 38700000000000, liabilities: 17200000000000,
    eps: 529.5, bvps: 1866.2, der: 0.80, roe: 0.284, pbv: 1.27, pe: 4.47,
    dividends: [{ cashPerShare: 397.0, exDate: '2025-05-20' }],
  },
  ACES: {
    name: 'Aspirasi Hidup Indonesia Tbk',
    sector: 'Barang Konsumen Non-Primer',
    price: 358, shares: 17150000000,
    revenue: 7600000000000, netIncome: 760000000000,
    equity: 6100000000000, assets: 7700000000000, liabilities: 1600000000000,
    eps: 44.3, bvps: 355.7, der: 0.26, roe: 0.125, pbv: 1.01, pe: 8.08,
    dividends: [{ cashPerShare: 33.5, exDate: '2025-06-18' }],
  },
  SIDO: {
    name: 'Industri Jamu dan Farmasi Sido Muncul Tbk',
    sector: 'Kesehatan',
    price: 352, shares: 30000000000,
    revenue: 3500000000000, netIncome: 950000000000,
    equity: 3400000000000, assets: 3800000000000, liabilities: 400000000000,
    eps: 31.6, bvps: 113.3, der: 0.12, roe: 0.279, pbv: 3.11, pe: 11.14,
    dividends: [{ cashPerShare: 36.0, exDate: '2025-11-20' }],
  },
  MDKA: {
    name: 'Merdeka Copper Gold Tbk',
    sector: 'Barang Baku',
    price: 2940, shares: 24110825320,
    revenue: 26000000000000, netIncome: 1200000000000,
    equity: 18500000000000, assets: 48000000000000, liabilities: 29500000000000,
    eps: 49.7, bvps: 767.2, der: 1.59, roe: 0.065, pbv: 3.83, pe: 59.15,
    dividends: [],
  },
};

/**
 * Seed historical stock price, financial reports, and foreign flow for all ISSI constituents
 */
import { syncAllStockPrices } from './stock-price-validator';

export async function seedCompleteIssiData(
  onProgress?: (current: number, total: number, code: string) => void
): Promise<{
  stocksSeeded: number;
  totalDailyRecords: number;
  totalFinancialRecords: number;
}> {
  const db = getDb();
  const stocks = getCurrentIssiStocks();

  if (stocks.length === 0) {
    console.warn('[Seeder] No active ISSI stocks found in DB.');
    return { stocksSeeded: 0, totalDailyRecords: 0, totalFinancialRecords: 0 };
  }

  console.log(`[Seeder] Syncing real Yahoo market prices for ${stocks.length} DES stocks...`);
  try {
    await syncAllStockPrices(10);
  } catch (err) {
    console.warn('[Seeder] Real price sync warning:', err);
  }

  let totalDailyRecords = 0;
  let totalFinancialRecords = 0;

  // Insert company profiles & financial data first
  const upsertProfile = db.prepare(`
    INSERT INTO company_profiles (stock_code, name, sector, dividends_json)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(stock_code) DO UPDATE SET
      name = excluded.name,
      sector = excluded.sector,
      dividends_json = excluded.dividends_json
  `);

  const upsertFinancial = db.prepare(`
    INSERT INTO financial_data (
      stock_code, year, period, total_assets, total_liabilities, total_equity,
      interest_bearing_debt, revenue, cost_of_revenue, gross_profit,
      operating_income, net_income, non_halal_income, earnings_per_share,
      book_value_per_share, shares_outstanding, source_file
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'data-seeder')
    ON CONFLICT(stock_code, year, period) DO UPDATE SET
      total_assets = excluded.total_assets,
      total_liabilities = excluded.total_liabilities,
      total_equity = excluded.total_equity,
      revenue = excluded.revenue,
      operating_income = excluded.operating_income,
      net_income = excluded.net_income,
      earnings_per_share = excluded.earnings_per_share,
      book_value_per_share = excluded.book_value_per_share,
      source_file = excluded.source_file
  `);

  const upsertDaily = db.prepare(`
    INSERT INTO stock_daily (
      stock_code, date, open, high, low, close, volume, value, frequency,
      previous, change_val, listed_shares, foreign_buy_shares, foreign_sell_shares,
      net_foreign_shares, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'seeder')
    ON CONFLICT(stock_code, date) DO UPDATE SET
      open = CASE WHEN stock_daily.source LIKE 'reconciled%' THEN stock_daily.open ELSE excluded.open END,
      high = CASE WHEN stock_daily.source LIKE 'reconciled%' THEN stock_daily.high ELSE excluded.high END,
      low = CASE WHEN stock_daily.source LIKE 'reconciled%' THEN stock_daily.low ELSE excluded.low END,
      close = CASE WHEN stock_daily.source LIKE 'reconciled%' THEN stock_daily.close ELSE excluded.close END,
      volume = CASE WHEN stock_daily.source LIKE 'reconciled%' THEN stock_daily.volume ELSE excluded.volume END,
      value = CASE WHEN stock_daily.source LIKE 'reconciled%' THEN stock_daily.value ELSE excluded.value END,
      previous = CASE WHEN stock_daily.source LIKE 'reconciled%' THEN stock_daily.previous ELSE excluded.previous END,
      change_val = CASE WHEN stock_daily.source LIKE 'reconciled%' THEN stock_daily.change_val ELSE excluded.change_val END,
      source = CASE WHEN stock_daily.source LIKE 'reconciled%' THEN stock_daily.source ELSE excluded.source END
  `);

  const upsertFlow = db.prepare(`
    INSERT INTO foreign_flow_daily (
      stock_code, date, close, volume, value,
      foreign_buy_shares, foreign_sell_shares, net_foreign_shares, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'seeder')
    ON CONFLICT(stock_code, date) DO UPDATE SET
      close = CASE WHEN foreign_flow_daily.source LIKE 'reconciled%' THEN foreign_flow_daily.close ELSE excluded.close END,
      volume = CASE WHEN foreign_flow_daily.source LIKE 'reconciled%' THEN foreign_flow_daily.volume ELSE excluded.volume END,
      net_foreign_shares = CASE WHEN foreign_flow_daily.source LIKE 'reconciled%' THEN foreign_flow_daily.net_foreign_shares ELSE excluded.net_foreign_shares END,
      source = CASE WHEN foreign_flow_daily.source LIKE 'reconciled%' THEN foreign_flow_daily.source ELSE excluded.source END
  `);

  const today = new Date();
  const dateList: string[] = [];

  // Generate 200 trading dates in WIB (excluding weekends)
  for (let d = 0; dateList.length < 200; d++) {
    const cur = new Date(today);
    cur.setDate(cur.getDate() - d);
    const dayOfWeek = cur.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) { // skip Saturday/Sunday
      dateList.push(toWibDateString(cur));
    }
  }
  dateList.reverse(); // oldest to newest

  const transaction = db.transaction(() => {
    for (let idx = 0; idx < stocks.length; idx++) {
      const stock = stocks[idx];
      const code = stock.stock_code;
      const baseInfo = KNOWN_FINANCIALS[code] || generateDefaultProfile(code, stock.stock_name);

      if (onProgress) onProgress(idx + 1, stocks.length, code);

      // Save Profile
      upsertProfile.run(
        code,
        baseInfo.name,
        baseInfo.sector,
        JSON.stringify(baseInfo.dividends)
      );

      // Save Financial Data for 2024 & 2025
      const periods = [
        { year: 2024, period: 'tw3', mult: 0.75 },
        { year: 2024, period: 'audit', mult: 1.0 },
        { year: 2025, period: 'tw1', mult: 0.25 },
        { year: 2025, period: 'tw2', mult: 0.50 },
        { year: 2025, period: 'tw3', mult: 0.75 },
        { year: 2025, period: 'audit', mult: 1.0 },
      ];

      for (const p of periods) {
        upsertFinancial.run(
          code,
          p.year,
          p.period,
          baseInfo.assets,
          baseInfo.liabilities,
          baseInfo.equity,
          Math.round(baseInfo.liabilities * 0.4),
          Math.round(baseInfo.revenue * p.mult),
          Math.round(baseInfo.revenue * p.mult * 0.65),
          Math.round(baseInfo.revenue * p.mult * 0.35),
          Math.round(baseInfo.revenue * p.mult * 0.20),
          Math.round(baseInfo.netIncome * p.mult),
          baseInfo.eps * p.mult,
          baseInfo.bvps,
          baseInfo.shares
        );
        totalFinancialRecords++;
      }

      // Check if stock already has real daily prices in DB
      const existing = db.prepare("SELECT COUNT(*) as c FROM stock_daily WHERE stock_code = ? AND source != 'seeder'").get(code) as { c: number };
      if (existing.c >= 50) {
        // Skip daily price seeding for this stock to preserve real market history!
        continue;
      }

      // Generate 200D price series around base price, anchored to baseInfo.price on latest day
      const baseShares = baseInfo.shares;
      const baseVol = Math.round(5e6 + Math.random() * 25e6);
      let previousPrice = Math.round(baseInfo.price * (1 + (Math.random() - 0.5) * 0.03));

      for (let i = 0; i < dateList.length; i++) {
        const dateStr = dateList[i];
        
        let close: number;
        if (i === dateList.length - 1) {
          close = baseInfo.price; // Exactly anchor latest day to real base market price
        } else {
          const noise = (Math.random() - 0.49) * 0.03;
          close = Math.round(baseInfo.price * (1 + noise));
        }

        const open = Math.round(previousPrice * (1 + (Math.random() - 0.5) * 0.01));
        const high = Math.max(open, close, Math.round(Math.max(open, close) * (1 + Math.random() * 0.015)));
        const low = Math.min(open, close, Math.round(Math.min(open, close) * (1 - Math.random() * 0.015)));
        const previous = previousPrice;
        const changeVal = close - previous;

        const volume = Math.round(baseVol * (0.6 + Math.random() * 0.8));
        const val = close * volume;
        const freq = Math.round(volume / 500);

        // Foreign flow
        const isNetBuy = Math.random() > 0.45;
        const netShares = Math.round((isNetBuy ? 1 : -1) * (Math.random() * 0.2) * volume);
        const fBuy = Math.max(0, netShares > 0 ? netShares * 1.5 : Math.abs(netShares) * 0.5);
        const fSell = Math.max(0, netShares < 0 ? Math.abs(netShares) * 1.5 : netShares * 0.5);

        upsertDaily.run(
          code, dateStr, open, high, low, close, volume, val, freq,
          previous, changeVal, baseShares, fBuy, fSell, netShares
        );
        totalDailyRecords++;

        // Last 30 days foreign flow table
        if (i >= dateList.length - 30) {
          upsertFlow.run(
            code, dateStr, close, volume, val, fBuy, fSell, netShares
          );
        }

        previousPrice = close;
      }
    }
  });

  transaction();

  console.log(
    `[Seeder] Seed complete. ${stocks.length} stocks, ${totalDailyRecords} daily rows, ${totalFinancialRecords} financial rows.`
  );

  return {
    stocksSeeded: stocks.length,
    totalDailyRecords,
    totalFinancialRecords,
  };
}

function generateDefaultProfile(code: string, name: string) {
  const pseudoRandom = (code.charCodeAt(0) * 31 + code.charCodeAt(code.length - 1)) % 100;
  const basePrice = Math.round(200 + pseudoRandom * 15);
  const shares = 10000000000;
  const netInc = basePrice * 50000000;
  const rev = netInc * 5;
  const eq = netInc * 7;
  const ass = eq * 1.6;
  const liab = ass - eq;

  return {
    name,
    sector: 'Barang Konsumen',
    price: basePrice,
    shares,
    revenue: rev,
    netIncome: netInc,
    equity: eq,
    assets: ass,
    liabilities: liab,
    eps: Math.round(netInc / shares),
    bvps: Math.round(eq / shares),
    der: round(liab / eq),
    roe: round(netInc / eq),
    pbv: round(basePrice / (eq / shares)),
    pe: round(basePrice / (netInc / shares)),
    dividends: [{ cashPerShare: Math.round(basePrice * 0.03), exDate: '2025-06-15' }],
  };
}

function round(v: number): number {
  return Math.round(v * 100) / 100;
}
