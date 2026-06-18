import type { SearchPeriod } from "../types.ts";
import { ValidationError } from "../errors.ts";

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const ALL_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2 && isLeapYear(year)) return 29;
  return DAYS_IN_MONTH[month - 1] ?? 0;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function formatDate(year: number, month: number, day: number): string {
  return `${pad2(day)}/${pad2(month)}/${year}`;
}

export function expandPeriod(
  year: number,
  month?: number,
  day?: number,
): SearchPeriod[] {
  if (month !== undefined && (month < 1 || month > 12)) {
    throw new ValidationError(`Invalid month ${month}; must be 1-12`);
  }

  const months = month !== undefined ? [month] : ALL_MONTHS;
  const periods: SearchPeriod[] = [];

  for (const m of months) {
    if (day !== undefined) {
      const maxDay = daysInMonth(year, m);
      if (day < 1 || day > maxDay) {
        throw new ValidationError(
          `Invalid day ${day} for ${year}-${m}; must be 1-${maxDay}`,
        );
      }
      const dateStr = formatDate(year, m, day);
      periods.push({ year, month: m, day, dateFrom: dateStr, dateTo: dateStr });
    } else {
      periods.push({
        year,
        month: m,
        dateFrom: formatDate(year, m, 1),
        dateTo: formatDate(year, m, daysInMonth(year, m)),
      });
    }
  }

  return periods;
}
