// ============================================================================
// GET /api/stock/[code] — Detailed 4-Pillar Stock Analysis
// Returns comprehensive breakdown for a specific stock ticker
// ============================================================================

import { NextResponse } from 'next/server';
import { calculateFullAnalysis } from '@/lib/services/asymmetric-calculator';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const stockCode = code.toUpperCase();
    const { searchParams } = new URL(request.url);
    const threshold = parseFloat(searchParams.get('threshold') || '3.0');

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
