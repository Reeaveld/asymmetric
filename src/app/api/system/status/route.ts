// ============================================================================
// GET /api/system/status — System Health & API Key Diagnosis
// Returns true readiness of all modules and data sources (no fake data)
// ============================================================================

import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/connection';

export async function GET() {
  try {
    const db = getDb();

    // Key checks
    const geminiKey = process.env.GEMINI_API_KEY || '';
    const zapiKey = process.env.ZAPI_KEY || '';
    const goapiKey = process.env.GOAPI_KEY || '';

    const hasGemini = geminiKey.length > 10 && !geminiKey.includes('your_');
    const hasZapi = zapiKey.length > 5 && !zapiKey.includes('xxxxxxxx');
    const hasGoapi = goapiKey.length > 5 && !goapiKey.includes('your_');

    // DB record counts
    let stockDailyCount = 0;
    let issiCount = 0;
    let newsCount = 0;
    let narrativeCount = 0;
    let financialCount = 0;
    let foreignFlowCount = 0;

    try {
      stockDailyCount = (db.prepare('SELECT COUNT(*) as c FROM stock_daily').get() as { c: number }).c;
      issiCount = (db.prepare('SELECT COUNT(*) as c FROM issi_constituents WHERE is_active = 1').get() as { c: number }).c;
      newsCount = (db.prepare('SELECT COUNT(*) as c FROM news_articles').get() as { c: number }).c;
      narrativeCount = (db.prepare('SELECT COUNT(*) as c FROM narrative_analysis').get() as { c: number }).c;
      financialCount = (db.prepare('SELECT COUNT(*) as c FROM financial_data').get() as { c: number }).c;
      foreignFlowCount = (db.prepare('SELECT COUNT(*) as c FROM foreign_flow_daily').get() as { c: number }).c;
    } catch {
      // Table might not exist yet
    }

    // Module readiness
    const fundamentalReady = financialCount > 0 || stockDailyCount > 0;
    const technicalReady = stockDailyCount >= 50;
    const bandarmologyReady = foreignFlowCount > 0 || stockDailyCount > 0;
    const narrativeReady = hasGemini && newsCount > 0;

    return NextResponse.json({
      success: true,
      apiKeys: {
        gemini: { configured: hasGemini, status: hasGemini ? 'active' : 'missing' },
        zapi: { configured: hasZapi, status: hasZapi ? 'active' : 'placeholder' },
        goapi: { configured: hasGoapi, status: hasGoapi ? 'active' : 'placeholder' },
      },
      modules: {
        fundamental: { ready: fundamentalReady, note: fundamentalReady ? 'Ready (computed from DB)' : 'Membutuhkan data keuangan / OHLCV' },
        technical: { ready: technicalReady, note: technicalReady ? 'Ready' : `Membutuhkan minimal 50 hari data OHLCV (${stockDailyCount} hari tersimpan)` },
        bandarmology: { ready: bandarmologyReady, note: bandarmologyReady ? 'Ready' : 'Membutuhkan ingesti data foreign flow' },
        narrative: { ready: narrativeReady, note: narrativeReady ? 'Ready' : hasGemini ? 'Belum ada artikel berita' : 'GEMINI_API_KEY belum dikonfigurasi' },
      },
      dataStats: {
        issiConstituents: issiCount,
        stockDailyRows: stockDailyCount,
        financialRows: financialCount,
        foreignFlowRows: foreignFlowCount,
        newsArticles: newsCount,
        narrativeAnalyses: narrativeCount,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}
