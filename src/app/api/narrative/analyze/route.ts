// ============================================================================
// POST /api/narrative/analyze — Trigger Narrative Analysis
// Runs LLM-powered analysis on stocks with recent news
// ============================================================================

import { NextResponse } from 'next/server';
import { analyzeAllNarratives } from '@/lib/services/narrative-analyzer';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const stockCodes = (body as { stockCodes?: string[] }).stockCodes || undefined;

    console.log(
      `[API /narrative/analyze] Starting analysis${stockCodes ? ` for ${stockCodes.length} stocks` : ' for all stocks with news'}...`
    );

    const result = await analyzeAllNarratives(stockCodes);

    return NextResponse.json({
      success: true,
      analyzed: result.analyzed,
      skipped: result.skipped,
      failed: result.failed,
      narratives: result.results.map(n => ({
        code: n.code,
        name: n.name,
        narrativeStrength: n.narrativeStrength,
        narrativeDirection: n.narrativeDirection,
        narrativeAge: n.narrativeAge,
      })),
      disclaimer: 'Narrative Intelligence bukan rekomendasi investasi. ' +
        'Hasil analisis wajib divalidasi silang dengan skor fundamental, bandarmologi, dan teknikal.',
    });
  } catch (error) {
    console.error('[API /narrative/analyze] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}
