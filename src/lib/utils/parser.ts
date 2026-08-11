/**
 * Helper utility to parse monetary/numeric price values from arbitrary string formats
 * Handles US (1,250.00) and Indonesian (1.250,00) separators.
 */
export function parsePriceNumber(val: unknown): number {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (val === null || val === undefined) return 0;
  let s = String(val).trim();
  if (s === '' || s === '-' || s === 'null' || s === 'undefined') return 0;

  // Strip currency symbols and extraneous whitespace
  s = s.replace(/Rp\s?/gi, '').replace(/\s+/g, '');

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');

  if (hasDot && hasComma) {
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Indonesian format e.g. "1.250,50" -> remove dots, replace comma with dot
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // US format e.g. "1,250.50" -> remove commas
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length !== 3) {
      // Decimal comma e.g. "1250,50" -> replace with dot
      s = s.replace(',', '.');
    } else {
      // Thousands comma e.g. "1,250" or "1,250,000" -> remove commas
      s = s.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = s.split('.');
    if (parts.length > 2) {
      // Multiple dots e.g. "1.250.000" -> thousands separators
      s = s.replace(/\./g, '');
    }
  }

  const num = parseFloat(s);
  return isNaN(num) ? 0 : num;
}
