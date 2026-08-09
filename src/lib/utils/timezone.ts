// ============================================================================
// Timezone Utility — WIB (Asia/Jakarta, UTC+7)
// Ensures consistent YYYY-MM-DD date formatting based on IDX market hours
// ============================================================================

/**
 * Get current date string in YYYY-MM-DD format for WIB (UTC+7) timezone.
 */
export function getWibDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Convert any ISO date string or Date object to WIB YYYY-MM-DD string.
 */
export function toWibDateString(input: string | Date | undefined | null): string {
  if (!input) return getWibDateString();
  const d = typeof input === 'string' ? new Date(input) : input;
  if (isNaN(d.getTime())) return getWibDateString();
  return getWibDateString(d);
}
