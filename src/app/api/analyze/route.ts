// ============================================================================
// POST /api/analyze — Trigger 4-Pillar Batch Analysis & Narrative Processing
// ============================================================================

import { NextResponse } from 'next/server';
import { analyzeAllNarratives } from '@/lib/services/narrative-analyzer';
import { analyzeAllStocks } from '@/lib/services/asymmetric-calculator';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const codes: string[] | undefined = body.codes;
    const runNarrative: boolean = body.runNarrative !== false; // default true

    let narrativeResult = { analyzed: 0, skipped: 0, failed: 0 };

    if (runNarrative) {
      narrativeResult = await analyzeAllNarratives(codes);
    }

    // Run 4-pillar analysis calculator
    const fullAnalysis = analyzeAllStocks(codes);

    return NextResponse.json({
      success: true,
      narrative: narrativeResult,
      totalAnalyzed: fullAnalysis.length,
      meetsThreshold: fullAnalysis.filter(a => a.meetsThreshold).length,
      message: `Berhasil menjalankan analisis untuk ${fullAnalysis.length} saham.`,
    });
  } catch (error) {
    console.error('[API /analyze] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}
