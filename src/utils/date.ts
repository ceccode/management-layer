export function formatDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const DAY_MS = 24 * 60 * 60 * 1000;

/** `days` may be a fraction of a day. */
export function getDateDaysAgo(days: number, fromDate: Date = new Date()): Date {
  return new Date(fromDate.getTime() - days * DAY_MS);
}

/** Whether the date falls in the `days` that end at `fromDate`: later dates are outside too. */
export function isWithinDays(dateStr: string, days: number, fromDate: Date = new Date()): boolean {
  const targetDate = new Date(dateStr);
  const cutoffDate = getDateDaysAgo(days, fromDate);
  return targetDate >= cutoffDate && targetDate <= fromDate;
}
