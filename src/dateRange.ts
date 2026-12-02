export interface DateRange { start: string; end: string }

// Include both boundary days and records that overlap the selected period.
export function matchesDateRange(row: { date: string; endDate?: string }, range: DateRange) {
  if (range.start && range.end && range.start > range.end) return false;
  if (!range.start && !range.end) return true;
  if (!row.date) return false;
  const end = row.endDate && row.endDate > row.date ? row.endDate : row.date;
  return (!range.start || end >= range.start) && (!range.end || row.date <= range.end);
}
