/** Date helpers shared by the fixture and the engines. No business logic. */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function startOfDay(d) {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export const TODAY = startOfDay(new Date());

function shift(days) {
  return new Date(TODAY.getTime() + days * MS_PER_DAY);
}

/** ISO date (YYYY-MM-DD) `n` days before today. */
export function daysAgo(n) {
  return n == null ? null : shift(-n).toISOString().slice(0, 10);
}

/** ISO date (YYYY-MM-DD) `n` days after today. */
export function daysFromNow(n) {
  return n == null ? null : shift(n).toISOString().slice(0, 10);
}

/** Whole days from today until `isoDate`. Negative when the date is past. */
export function daysUntil(isoDate) {
  if (!isoDate) return null;
  return Math.round((startOfDay(new Date(isoDate + 'T00:00:00')) - TODAY) / MS_PER_DAY);
}

/** True when `isoDate` is today or later. */
export function isFuture(isoDate) {
  const d = daysUntil(isoDate);
  return d != null && d > 0;
}
