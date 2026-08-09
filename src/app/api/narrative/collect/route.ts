// ============================================================================
// POST /api/narrative/collect — Trigger News Collection
// Collects news from RSS feeds and corporate action sources
// ============================================================================

import { NextResponse } from 'next/server';
import { collectAllNews, collectCorporateActions } from '@/lib/services/news-collector';

export async function POST() {
  try {
    console.log('[API /narrative/collect] Starting news collection...');

    // Collect from RSS feeds
    const rssResult = await collectAllNews();

    // Collect corporate actions from Zapi
    const corpResult = await collectCorporateActions();

    return NextResponse.json({
      success: true,
      rss: {
        totalFound: rssResult.totalFound,
        totalInserted: rssResult.totalInserted,
        sources: rssResult.results.map(r => ({
          source: r.source,
          found: r.articlesFound,
          inserted: r.articlesInserted,
          errors: r.errors,
        })),
      },
      corporateActions: {
        found: corpResult.articlesFound,
        inserted: corpResult.articlesInserted,
        errors: corpResult.errors,
      },
      message: `Collected ${rssResult.totalInserted + corpResult.articlesInserted} new articles ` +
        `from ${rssResult.results.length + 1} sources`,
    });
  } catch (error) {
    console.error('[API /narrative/collect] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}
