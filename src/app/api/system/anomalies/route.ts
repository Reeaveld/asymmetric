import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/connection';

export async function GET() {
  try {
    const db = getDb();
    const anomalies = db.prepare(`
      SELECT id, stock_code as stockCode, date, source, close_price as closePrice, previous_price as previousPrice, change_pct as changePct, status, notes, created_at as createdAt
      FROM price_validation_logs
      WHERE status = 'anomaly_rejected'
      ORDER BY created_at DESC
      LIMIT 100
    `).all();

    return NextResponse.json({
      success: true,
      data: anomalies,
    });
  } catch (error) {
    console.error('[API /api/system/anomalies] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      },
      { status: 500 }
    );
  }
}
