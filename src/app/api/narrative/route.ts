// ============================================================================
// GET /api/narrative — Top Narrative Stocks
// Returns narrative analysis results sorted by narrative strength
// ============================================================================

import { NextResponse } from 'next/server';
import { getDb, getTopNarrativeStocks, ensureNarrativeTables } from '@/lib/db/connection';
import type { NarrativeAnalysis, NarrativeCatalyst, NarrativeSource, NarrativeAge, NarrativeDirection } from '@/lib/data-sources/types';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '20', 10);
    const date = searchParams.get('date') || undefined;

    const db = getDb();
    ensureNarrativeTables(db);

    const rows = getTopNarrativeStocks(db, date, limit);

    // Transform DB rows into NarrativeAnalysis objects
    const narratives: NarrativeAnalysis[] = rows.map(row => ({
      code: row.stock_code as string,
      name: (row.stock_name as string) || (row.stock_code as string),
      date: row.date as string,
      narrativeStrength: row.narrative_strength as number,
      narrativeSummary: row.narrative_summary as string,
      narrativeDirection: (row.narrative_direction as NarrativeDirection) || 'neutral',
      catalysts: safeJsonParse<NarrativeCatalyst[]>(row.catalysts_json as string, []),
      sources: safeJsonParse<NarrativeSource[]>(row.sources_json as string, []),
      narrativeAge: (row.narrative_age as NarrativeAge) || 'stale',
      crossSourceConfirmation: (row.cross_source_confirmation as number) || 0,
      llmModel: (row.llm_model as string) || '',
      analyzedAt: (row.analyzed_at as string) || '',
    }));

    const targetDate = date || narratives[0]?.date || new Date().toISOString().split('T')[0];
    const totalRow = db.prepare(`
      SELECT COUNT(DISTINCT stock_code) as total
      FROM narrative_analysis
      WHERE date = ?
    `).get(targetDate) as { total: number } | undefined;
    const totalAnalyzed = totalRow?.total || narratives.length;

    return NextResponse.json({
      success: true,
      data: narratives,
      count: narratives.length,
      totalAnalyzed,
      date: narratives[0]?.date || null,
      disclaimer: 'Narrative Intelligence bukan rekomendasi investasi. ' +
        'Selalu validasi silang dengan analisis fundamental, bandarmologi, dan teknikal.',
    });
  } catch (error) {
    console.error('[API /narrative] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}

function safeJsonParse<T>(json: string | null | undefined, fallback: T): T {
  if (!json) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}
