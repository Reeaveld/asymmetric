// ============================================================================
// GET /api/stock/[code] — Detailed 4-Pillar Stock Analysis
// Returns comprehensive breakdown for a specific stock ticker
// ============================================================================

import { NextResponse } from 'next/server';
import { calculateFullAnalysis } from '@/lib/services/asymmetric-calculator';
import { ingestStockHistory } from '@/lib/services/stock-history-ingestion';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const stockCode = code.toUpperCase();
    const { searchParams } = new URL(request.url);
    const threshold = parseFloat(searchParams.get('threshold') || '3.0');

    // Ingest latest real market data from Yahoo/API if needed
    try {
      await ingestStockHistory(stockCode, 200);
    } catch (ingestErr) {
      console.warn(`[API /stock/${stockCode}] Ingest warning:`, ingestErr);
    }

    const analysis = calculateFullAnalysis(stockCode, undefined, threshold);

    return NextResponse.json({
      success: true,
      data: analysis,
    });
  } catch (error) {
    console.error('[API /stock/[code]] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}
