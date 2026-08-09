// ============================================================================
// GET /api/narrative/[code] — Narrative Detail for a Specific Stock
// Returns narrative history and associated news articles
// ============================================================================

import { NextResponse } from 'next/server';
import {
  getDb,
  getNarrativeByStock,
  getRecentNewsByStock,
  ensureNarrativeTables,
} from '@/lib/db/connection';
import type {
  NarrativeAnalysis,
  NarrativeCatalyst,
  NarrativeSource,
  NarrativeAge,
  NarrativeDirection,
  NewsArticle,
  NewsCategory,
} from '@/lib/data-sources/types';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const stockCode = code.toUpperCase();

    const db = getDb();
    ensureNarrativeTables(db);

    // Get narrative analysis history
    const narrativeRows = getNarrativeByStock(db, stockCode, 7);

    const narratives: NarrativeAnalysis[] = narrativeRows.map(row => ({
      code: row.stock_code as string,
      name: (row.stock_name as string) || stockCode,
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

    // Get recent news articles
    const newsRows = getRecentNewsByStock(db, stockCode, 14);

    const articles: NewsArticle[] = newsRows.map(row => ({
      id: row.id as number,
      title: row.title as string,
      source: row.source as string,
      url: row.url as string,
      publishedAt: row.published_at as string,
      snippet: (row.snippet as string) || '',
      stockCodes: safeJsonParse<string[]>(row.stock_codes_json as string, []),
      category: (row.category as NewsCategory) || 'other',
    }));

    return NextResponse.json({
      success: true,
      stockCode,
      latest: narratives[0] || null,
      history: narratives,
      articles,
      disclaimer: 'Narrative Intelligence bukan rekomendasi investasi. ' +
        'Selalu validasi silang dengan analisis fundamental, bandarmologi, dan teknikal.',
    });
  } catch (error) {
    console.error('[API /narrative/[code]] Error:', error);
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
