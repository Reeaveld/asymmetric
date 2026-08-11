// ============================================================================
// GET /api/system/status — System Health, OpenRouter Diagnosis & Reliability Metrics
// Returns true readiness of all modules and data sources (no fake data)
// ============================================================================

import { NextResponse, NextRequest } from 'next/server';
import { getDb } from '@/lib/db/connection';
import { runControlGroupPriceTest } from '@/lib/services/automated-price-tester';

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const searchParams = request.nextUrl.searchParams;
    const shouldRunControlTest = searchParams.get('test_control') === '1';

    // Key checks
    const openrouterKey = process.env.OPENROUTER_API_KEY || '';
    const zapiKey = process.env.ZAPI_KEY || '';

    const hasOpenRouter = openrouterKey.length > 10 && !openrouterKey.includes('your_');
    const hasZapi = zapiKey.length > 5 && !zapiKey.includes('xxxxxxxx');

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

    // Data Source Metrics
    let sourceMetrics: Array<Record<string, unknown>> = [];
    try {
      db.prepare("DELETE FROM data_source_metrics WHERE source_name = 'GoAPI.io' OR source_name = 'goapi'").run();
      sourceMetrics = db.prepare(`
        SELECT source_name, total_fetches, success_count, error_count, anomaly_count, last_success
        FROM data_source_metrics
      `).all() as Array<Record<string, unknown>>;
    } catch {
      // Metrics table created on first test run
    }

    // News Collection Cycle Stats
    let lastNewsCount = 0;
    let lastNewsAt = '';
    let lastNewsSources = [];

    try {
      const countVal = db.prepare("SELECT value FROM app_config WHERE key = 'news_last_collected_count'").get() as { value: string } | undefined;
      const atVal = db.prepare("SELECT value FROM app_config WHERE key = 'news_last_collected_at'").get() as { value: string } | undefined;
      const sourcesVal = db.prepare("SELECT value FROM app_config WHERE key = 'news_last_collection_sources'").get() as { value: string } | undefined;

      if (countVal) lastNewsCount = parseInt(countVal.value);
      if (atVal) lastNewsAt = atVal.value;
      if (sourcesVal) lastNewsSources = JSON.parse(sourcesVal.value);
    } catch {
      // Table or key might not exist yet
    }

    // Module readiness
    const fundamentalReady = financialCount > 0 || stockDailyCount > 0;
    const technicalReady = stockDailyCount >= 50;
    const bandarmologyReady = foreignFlowCount > 0 || stockDailyCount > 0;
    const narrativeReady = hasOpenRouter && newsCount > 0;

    let controlTestResults = null;
    if (shouldRunControlTest) {
      controlTestResults = await runControlGroupPriceTest();
    }

    let isDailyLimitExceeded = false;
    try {
      const limitExceededRow = db.prepare("SELECT value FROM app_config WHERE key = 'openrouter_daily_limit_exceeded'").get() as { value: string } | undefined;
      isDailyLimitExceeded = limitExceededRow?.value === 'true';
    } catch {
      // Table or key might not exist yet
    }

    return NextResponse.json({
      success: true,
      apiKeys: {
        openrouter: { 
          configured: hasOpenRouter, 
          status: hasOpenRouter ? 'active' : 'missing', 
          model: 'nvidia/nemotron-3-super-120b-a12b:free',
          dailyLimitExceeded: isDailyLimitExceeded
        },
        zapi: { configured: hasZapi, status: hasZapi ? 'active' : 'placeholder' },
        yahoo: { configured: true, status: 'active (public_free)' },
      },
      sourceReliabilityMetrics: sourceMetrics,
      newsCollectionStats: {
        lastCollectedCount: lastNewsCount,
        lastCollectedAt: lastNewsAt,
        sourceBreakdown: lastNewsSources,
      },
      modules: {
        fundamental: { ready: fundamentalReady, note: fundamentalReady ? 'Ready' : 'Membutuhkan data keuangan / OHLCV' },
        technical: { ready: technicalReady, note: technicalReady ? 'Ready' : `Membutuhkan minimal 50 hari data OHLCV (${stockDailyCount} hari tersimpan)` },
        bandarmology: { ready: bandarmologyReady, note: bandarmologyReady ? 'Ready' : 'Membutuhkan ingesti data foreign flow' },
        narrative: { ready: narrativeReady, note: narrativeReady ? 'Ready (Nemotron LLM)' : hasOpenRouter ? 'Belum ada artikel berita' : 'OPENROUTER_API_KEY belum dikonfigurasi' },
      },
      dataStats: {
        issiConstituents: issiCount,
        stockDailyRows: stockDailyCount,
        financialRows: financialCount,
        foreignFlowRows: foreignFlowCount,
        newsArticles: newsCount,
        narrativeAnalyses: narrativeCount,
      },
      controlTestResults,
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

export async function POST() {
  try {
    const summary = await runControlGroupPriceTest();
    return NextResponse.json({ success: true, summary });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
