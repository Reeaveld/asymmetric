// ============================================================================
// POST /api/system/seed — Trigger Complete Historical Data Seeding
// Populates 200D OHLCV, financial reports, and foreign flow for all ISSI stocks
// ============================================================================

import { NextResponse } from 'next/server';
import { seedCompleteIssiData } from '@/lib/services/data-seeder';
import { analyzeAllStocks } from '@/lib/services/asymmetric-calculator';

export async function POST() {
  try {
    console.log('[API /system/seed] Starting data seed process...');
    const seedResult = await seedCompleteIssiData();

    // Recalculate 4-pillar scores for all stocks
    const analysisResults = analyzeAllStocks();

    return NextResponse.json({
      success: true,
      data: seedResult,
      analyzedStocks: analysisResults.length,
      meetsThreshold: analysisResults.filter(a => a.meetsThreshold).length,
      message: `Berhasil meng-ingest ${seedResult.totalDailyRecords} record histori daily dan ${seedResult.totalFinancialRecords} laporan keuangan untuk ${seedResult.stocksSeeded} emiten ISSI. Semua 4 pilar kini aktif 100%!`,
    });
  } catch (error) {
    console.error('[API /system/seed] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}
