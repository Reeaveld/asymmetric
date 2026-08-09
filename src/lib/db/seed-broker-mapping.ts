// ============================================================================
// Broker Code → Category Mapping Seed Data
// Source: IDX Exchange Members list + known digital broker codes
// This mapping is EDITABLE by users via the Settings page
// ============================================================================

import { getDb, upsertBrokerMapping } from './connection';

interface BrokerSeed {
  broker_code: string;
  broker_name: string;
  category: 'retail_digital' | 'institution_local' | 'institution_foreign' | 'crossing_custodian' | 'unknown';
  notes: string;
}

// Known broker code mappings as of 2026
// NOTE: Broker codes can change over time. Users can update these via Settings.
const BROKER_SEEDS: BrokerSeed[] = [
  // ---- Retail Digital Brokers ----
  { broker_code: 'XL', broker_name: 'Stockbit/Bibit Sekuritas', category: 'retail_digital', notes: 'Platform Stockbit & Bibit' },
  { broker_code: 'PD', broker_name: 'Phintraco Sekuritas', category: 'retail_digital', notes: 'Stockbit broker partner' },
  { broker_code: 'XC', broker_name: 'Ajaib Sekuritas', category: 'retail_digital', notes: 'Platform Ajaib' },
  { broker_code: 'AK', broker_name: 'Ajaib Sekuritas (alt)', category: 'retail_digital', notes: 'Ajaib alternative code' },
  { broker_code: 'YP', broker_name: 'Indo Premier Sekuritas', category: 'retail_digital', notes: 'IPOT platform' },
  { broker_code: 'EP', broker_name: 'MNC Sekuritas', category: 'retail_digital', notes: 'MotionTrade platform' },
  { broker_code: 'TP', broker_name: 'Tanamduit/Bareksa Sekuritas', category: 'retail_digital', notes: 'Digital platform' },
  { broker_code: 'FZ', broker_name: 'FBS Sekuritas Indonesia', category: 'retail_digital', notes: 'Digital broker' },
  { broker_code: 'SQ', broker_name: 'Jago Sekuritas', category: 'retail_digital', notes: 'Digital broker' },
  { broker_code: 'DR', broker_name: 'RHB Sekuritas', category: 'retail_digital', notes: 'Also institutional' },

  // ---- Institution Local Brokers ----
  { broker_code: 'CC', broker_name: 'Mandiri Sekuritas', category: 'institution_local', notes: 'BUMN bank subsidiary' },
  { broker_code: 'DX', broker_name: 'BNI Sekuritas', category: 'institution_local', notes: 'BUMN bank subsidiary' },
  { broker_code: 'NI', broker_name: 'BCA Sekuritas', category: 'institution_local', notes: 'BCA subsidiary' },
  { broker_code: 'OD', broker_name: 'Bahana Sekuritas', category: 'institution_local', notes: 'Institutional broker' },
  { broker_code: 'GR', broker_name: 'BRI Danareksa Sekuritas', category: 'institution_local', notes: 'BUMN merged entity' },
  { broker_code: 'IF', broker_name: 'Trimegah Sekuritas', category: 'institution_local', notes: 'Local institutional' },
  { broker_code: 'MS', broker_name: 'Samuel Sekuritas', category: 'institution_local', notes: 'Local institutional' },
  { broker_code: 'AI', broker_name: 'Panin Sekuritas', category: 'institution_local', notes: 'Local institutional' },
  { broker_code: 'KI', broker_name: 'Sinarmas Sekuritas', category: 'institution_local', notes: 'Sinarmas group' },
  { broker_code: 'NG', broker_name: 'Mirae Asset Sekuritas', category: 'institution_local', notes: 'Large local-foreign hybrid' },
  { broker_code: 'PG', broker_name: 'Henan Putihrai Sekuritas', category: 'institution_local', notes: 'Local institutional' },
  { broker_code: 'KK', broker_name: 'Philip Sekuritas', category: 'institution_local', notes: 'Phillip Capital Indonesia' },

  // ---- Institution Foreign Brokers ----
  { broker_code: 'BK', broker_name: 'Bank of America Securities', category: 'institution_foreign', notes: 'BofA Merrill Lynch' },
  { broker_code: 'CS', broker_name: 'UBS Sekuritas', category: 'institution_foreign', notes: 'Former Credit Suisse, now UBS' },
  { broker_code: 'RX', broker_name: 'Macquarie Sekuritas', category: 'institution_foreign', notes: 'Australian investment bank' },
  { broker_code: 'ZP', broker_name: 'Morgan Stanley Sekuritas', category: 'institution_foreign', notes: 'US investment bank' },
  { broker_code: 'YU', broker_name: 'CGS-CIMB Sekuritas', category: 'institution_foreign', notes: '90% foreign-owned' },
  { broker_code: 'ML', broker_name: 'Merrill Lynch Indonesia', category: 'institution_foreign', notes: 'BofA subsidiary' },
  { broker_code: 'CL', broker_name: 'CLSA Sekuritas', category: 'institution_foreign', notes: 'Hong Kong-based' },
  { broker_code: 'DB', broker_name: 'Deutsche Sekuritas', category: 'institution_foreign', notes: 'Deutsche Bank' },
  { broker_code: 'JP', broker_name: 'J.P. Morgan Sekuritas', category: 'institution_foreign', notes: 'US investment bank' },
  { broker_code: 'GS', broker_name: 'Goldman Sachs Sekuritas', category: 'institution_foreign', notes: 'US investment bank' },
  { broker_code: 'LG', broker_name: 'Nomura Sekuritas', category: 'institution_foreign', notes: 'Japanese broker' },

  // ---- Crossing/Custodian ----
  { broker_code: 'KZ', broker_name: 'Deutsche Bank Custodian', category: 'crossing_custodian', notes: 'Custodian bank' },
  { broker_code: 'HS', broker_name: 'HSBC Sekuritas', category: 'crossing_custodian', notes: 'Custodian/crossing' },
  { broker_code: 'BP', broker_name: 'BNP Paribas Sekuritas', category: 'crossing_custodian', notes: 'Custodian' },
];

/**
 * Seed the broker mapping table with known broker codes.
 * Does NOT overwrite manual user edits (is_manual_override = 1).
 */
export function seedBrokerMapping(): void {
  const db = getDb();
  const upsert = upsertBrokerMapping(db);

  const transaction = db.transaction(() => {
    for (const broker of BROKER_SEEDS) {
      upsert.run({
        broker_code: broker.broker_code,
        broker_name: broker.broker_name,
        category: broker.category,
        is_manual_override: 0,
        notes: broker.notes,
      });
    }
  });

  transaction();
  console.log(`[DB] Seeded ${BROKER_SEEDS.length} broker mappings`);
}

/**
 * Get all broker mappings from database
 */
export function getAllBrokerMappings(): BrokerSeed[] {
  const db = getDb();
  return db.prepare(
    'SELECT broker_code, broker_name, category, notes FROM broker_mapping ORDER BY category, broker_code'
  ).all() as BrokerSeed[];
}

/**
 * Get broker category by code
 */
export function getBrokerCategory(code: string): string {
  const db = getDb();
  const row = db.prepare(
    'SELECT category FROM broker_mapping WHERE broker_code = ?'
  ).get(code) as { category: string } | undefined;
  return row?.category || 'unknown';
}
