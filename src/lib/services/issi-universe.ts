// ============================================================================
// ISSI Universe Service — Re-export Proxy to DES Universe Ground Truth
// Re-exports official DES 2026 constituents (KEP-21/D.04/2026) from des-universe.ts
// ============================================================================

export {
  refreshIssiUniverse,
  getCurrentIssiStocks,
  isInIssi,
  isOfficialDesStock,
  OFFICIAL_DES_2026,
  syncDesUniverseToDb,
} from './des-universe';
