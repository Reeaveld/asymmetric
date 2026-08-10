// ============================================================================
// GET /api/dashboard — Full 4-Pillar Watchlist & Asymmetric Bets
// Returns calculated scores (Fundamental, Technical, Bandarmology, Narrative)
// for all ISSI stocks.
// ============================================================================

import { NextResponse } from 'next/server';
import { analyzeAllStocks, calculateFullAnalysis } from '@/lib/services/asymmetric-calculator';
import { ingestStockHistory } from '@/lib/services/stock-history-ingestion';
import { getDb } from '@/lib/db/connection';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const code = searchParams.get('code') || undefined;
    const threshold = parseFloat(searchParams.get('threshold') || '3.0');

    if (code) {
      const stockCode = code.toUpperCase();
      try {
        await ingestStockHistory(stockCode, 200);
      } catch (ingestErr) {
        console.warn(`[API /dashboard code=${stockCode}] Ingest warning:`, ingestErr);
      }

      // Single stock detail query
      const stockResult = calculateFullAnalysis(stockCode, undefined, threshold);
      return NextResponse.json({
        success: true,
        data: stockResult,
      });
    }

    // Full watchlist query
    const results = analyzeAllStocks(undefined, threshold);
    const sliced = results.slice(0, limit);

    // Summary statistics
    const totalStocks = results.length;
    const meetsThresholdCount = results.filter(r => r.meetsThreshold).length;
    const highConfidenceCount = results.filter(r => r.confidence === 'high').length;

    // Check system capabilities
    const db = getDb();
    const isOpenRouterConfigured = !!(process.env.OPENROUTER_API_KEY && !process.env.OPENROUTER_API_KEY.includes('your_'));
    const isZapiConfigured = !!(process.env.ZAPI_KEY && !process.env.ZAPI_KEY.includes('xxxxxxxx'));

    const stockDailyCount = (db.prepare('SELECT COUNT(*) as c FROM stock_daily').get() as { c: number }).c;
    const newsCount = (db.prepare('SELECT COUNT(*) as c FROM news_articles').get() as { c: number }).c;

    return NextResponse.json({
      success: true,
      data: sliced,
      count: sliced.length,
      totalStocks,
      meetsThresholdCount,
      highConfidenceCount,
      systemStatus: {
        openrouterConfigured: isOpenRouterConfigured,
        zapiConfigured: isZapiConfigured,
        stockDailyRecords: stockDailyCount,
        newsArticlesRecords: newsCount,
      },
      disclaimer: 'Analisis 4-Pillar (Fundamental, Teknikal, Bandarmologi, Narasi) adalah alat bantu keputusan, bukan rekomendasi investasi pasti. Selalu lakukan analisis mandiri (DYOR).',
    });
  } catch (error) {
    console.error('[API /dashboard] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}
