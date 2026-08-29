/** Resolves a (year, month) query — defaulting to the current server date, never hard-coded — into UTC month boundaries. */
export function resolveMonthBoundaries(
  year: number | undefined,
  month: number | undefined,
): { monthStart: Date; monthEnd: Date } {
  const now = new Date();
  const resolvedYear = year ?? now.getUTCFullYear();
  const resolvedMonth = month ?? now.getUTCMonth() + 1; // 1-12

  const monthStart = new Date(Date.UTC(resolvedYear, resolvedMonth - 1, 1, 0, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(resolvedYear, resolvedMonth, 0, 23, 59, 59, 999));
  return { monthStart, monthEnd };
}

export function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const zeroBased = month - 1 + delta;
  const newYear = year + Math.floor(zeroBased / 12);
  const newMonth = ((zeroBased % 12) + 12) % 12; // handle negative delta
  return { year: newYear, month: newMonth + 1 };
}

export function endOfMonth(year: number, month: number): Date {
  return new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
}
