import { BadRequestException } from '@nestjs/common';

export const DEFAULT_BUSINESS_TIMEZONE = 'Europe/Istanbul';

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_PREFIX_REGEX = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]|$)/;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

export interface BusinessDateParts {
  year: number;
  month: number;
  day: number;
}

interface WallTimeParts extends BusinessDateParts {
  hour: number;
  minute: number;
  second: number;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function assertValidCalendarDate(
  year: number,
  month: number,
  day: number,
  rawInput: string,
): void {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new BadRequestException(`Geçersiz takvim tarihi: ${rawInput}`);
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new BadRequestException(`Geçersiz takvim tarihi: ${rawInput}`);
  }
}

function parseIsoTimestamp(dateStr: string): Date {
  const trimmed = dateStr.trim();
  const prefixMatch = ISO_DATE_PREFIX_REGEX.exec(trimmed);
  if (prefixMatch) {
    assertValidCalendarDate(
      Number(prefixMatch[1]),
      Number(prefixMatch[2]),
      Number(prefixMatch[3]),
      dateStr,
    );
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(`Geçersiz tarih formatı: ${dateStr}`);
  }
  return parsed;
}

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

function getZonedWallTimeParts(date: Date, timeZone: string): WallTimeParts {
  const parts = getFormatter(timeZone).formatToParts(date);
  let year = 0;
  let month = 0;
  let day = 0;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const part of parts) {
    switch (part.type) {
      case 'year':
        year = Number(part.value);
        break;
      case 'month':
        month = Number(part.value);
        break;
      case 'day':
        day = Number(part.value);
        break;
      case 'hour':
        hour = Number(part.value);
        break;
      case 'minute':
        minute = Number(part.value);
        break;
      case 'second':
        second = Number(part.value);
        break;
    }
  }

  // Guard against ICU environments emitting 24 for midnight
  if (hour === 24) {
    hour = 0;
  }

  return { year, month, day, hour, minute, second };
}

/**
 * Returns the offset in milliseconds (localWallTimeAsUtc - utcEpoch) for a
 * given UTC instant in the target IANA timezone.
 */
function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const { year, month, day, hour, minute, second } = getZonedWallTimeParts(
    date,
    timeZone,
  );
  const localAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const utcWithoutMs =
    date.getTime() - (((date.getTime() % 1000) + 1000) % 1000);
  return localAsUtcMs - utcWithoutMs;
}

/**
 * Converts wall-clock date/time components in `timeZone` to the corresponding
 * UTC Date instant. Performs a second-pass offset check and round-trip
 * verification to handle DST gaps (such as nonexistent midnights) by advancing
 * to the first valid instant at or after the requested wall time.
 */
function zonedDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timeZone: string,
): Date {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const offset1 = getTimeZoneOffsetMs(new Date(utcGuess), timeZone);
  let candidate = utcGuess - offset1;
  const offset2 = getTimeZoneOffsetMs(new Date(candidate), timeZone);
  if (offset2 !== offset1) {
    candidate = utcGuess - offset2;
  }

  const requestedAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  for (let i = 0; i < 2; i++) {
    const actual = getZonedWallTimeParts(new Date(candidate), timeZone);
    const actualAsUtcMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
    );
    const diffMs = requestedAsUtcMs - actualAsUtcMs;
    if (diffMs <= 0) {
      break;
    }
    candidate += diffMs;
  }

  return new Date(candidate);
}

export interface DateRangeFilter {
  gte?: Date;
  lte?: Date;
}

export interface BusinessDateRange {
  gte: Date;
  lte: Date;
}

export type BusinessDateGroupBy = 'day' | 'week' | 'month';

/**
 * Returns the calendar date parts (`year`, `month` 1-12, `day` 1-31) of `date`
 * in `timeZone`.
 */
export function getBusinessDateParts(
  date: Date = new Date(),
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): BusinessDateParts {
  const { year, month, day } = getZonedWallTimeParts(date, timeZone);
  return { year, month, day };
}

/**
 * Formats `date` as `YYYY-MM-DD` in `timeZone`.
 */
export function formatBusinessDate(
  date: Date = new Date(),
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): string {
  const { year, month, day } = getBusinessDateParts(date, timeZone);
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Returns the number of calendar days in the given `(year, month)` where
 * `month` is 1-12.
 */
export function daysInCalendarMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Returns the start of the ISO week (Monday `00:00:00.000`) containing
 * `referenceDate` in `timeZone`.
 */
export function startOfBusinessWeek(
  referenceDate: Date = new Date(),
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): Date {
  const { year, month, day } = getBusinessDateParts(referenceDate, timeZone);
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  const monday = new Date(Date.UTC(year, month - 1, day - daysSinceMonday));
  return zonedDateTimeToUtc(
    monday.getUTCFullYear(),
    monday.getUTCMonth() + 1,
    monday.getUTCDate(),
    0,
    0,
    0,
    0,
    timeZone,
  );
}

/**
 * Returns the start of the calendar month (`01 00:00:00.000`) containing
 * `referenceDate` in `timeZone`.
 */
export function startOfBusinessMonth(
  referenceDate: Date = new Date(),
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): Date {
  const { year, month } = getBusinessDateParts(referenceDate, timeZone);
  return zonedDateTimeToUtc(year, month, 1, 0, 0, 0, 0, timeZone);
}

/**
 * Returns the end of the calendar month (`lastDay 23:59:59.999`) containing
 * `referenceDate` in `timeZone`.
 */
export function endOfBusinessMonth(
  referenceDate: Date = new Date(),
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): Date {
  const { year, month } = getBusinessDateParts(referenceDate, timeZone);
  const lastDay = daysInCalendarMonth(year, month);
  return zonedDateTimeToUtc(year, month, lastDay, 23, 59, 59, 999, timeZone);
}

/**
 * Returns the start of the calendar year (`01-01 00:00:00.000`) containing
 * `referenceDate` in `timeZone`.
 */
export function startOfBusinessYear(
  referenceDate: Date = new Date(),
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): Date {
  const { year } = getBusinessDateParts(referenceDate, timeZone);
  return zonedDateTimeToUtc(year, 1, 1, 0, 0, 0, 0, timeZone);
}

/**
 * Parses a date input as the start of a business calendar day (`00:00:00.000`)
 * in `timeZone` when given a plain `YYYY-MM-DD` string. Full ISO timestamps
 * are parsed as-is with no clamping.
 */
export function startOfBusinessDay(
  dateStr: string,
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): Date {
  const match = DATE_ONLY_REGEX.exec(dateStr.trim());
  if (!match) {
    return parseIsoTimestamp(dateStr);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  assertValidCalendarDate(year, month, day, dateStr);
  return zonedDateTimeToUtc(year, month, day, 0, 0, 0, 0, timeZone);
}

/**
 * Parses a date input as the end of a business calendar day (`23:59:59.999`)
 * in `timeZone` when given a plain `YYYY-MM-DD` string. Full ISO timestamps
 * are parsed as-is with no clamping.
 */
export function endOfBusinessDay(
  dateStr: string,
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): Date {
  const match = DATE_ONLY_REGEX.exec(dateStr.trim());
  if (!match) {
    return parseIsoTimestamp(dateStr);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  assertValidCalendarDate(year, month, day, dateStr);
  return zonedDateTimeToUtc(year, month, day, 23, 59, 59, 999, timeZone);
}

/**
 * Builds a Prisma-compatible `{ gte?, lte? }` date range filter interpreting
 * `YYYY-MM-DD` inputs as calendar days in `timeZone`, while passing full ISO
 * timestamps through unchanged.
 */
export function toBusinessDayRange(
  startDate?: string,
  endDate?: string,
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): DateRangeFilter {
  const range: DateRangeFilter = {};
  if (startDate) {
    range.gte = startOfBusinessDay(startDate, timeZone);
  }
  if (endDate) {
    range.lte = endOfBusinessDay(endDate, timeZone);
  }
  return range;
}

/**
 * Returns the full business calendar year range
 * (`YYYY-01-01 00:00:00.000` .. `YYYY-12-31 23:59:59.999`) in `timeZone`.
 */
export function getBusinessYearDateRange(
  year: number,
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): BusinessDateRange {
  assertValidCalendarDate(year, 1, 1, String(year));
  return {
    gte: zonedDateTimeToUtc(year, 1, 1, 0, 0, 0, 0, timeZone),
    lte: zonedDateTimeToUtc(year, 12, 31, 23, 59, 59, 999, timeZone),
  };
}

/**
 * Returns the full business calendar month range
 * (`YYYY-MM-01 00:00:00.000` .. `YYYY-MM-lastDay 23:59:59.999`) in `timeZone`,
 * where `month` is 1-12.
 */
export function getBusinessMonthDateRange(
  year: number,
  month: number,
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): BusinessDateRange {
  assertValidCalendarDate(year, month, 1, `${year}-${pad2(month)}`);
  const lastDay = daysInCalendarMonth(year, month);
  return {
    gte: zonedDateTimeToUtc(year, month, 1, 0, 0, 0, 0, timeZone),
    lte: zonedDateTimeToUtc(year, month, lastDay, 23, 59, 59, 999, timeZone),
  };
}

/**
 * Formats a grouping key for `date` in `timeZone`:
 * - `'day'` (default): `'YYYY-MM-DD'`
 * - `'week'`: `'YYYY-MM-DD'` of the ISO week's Monday in `timeZone`
 * - `'month'`: `'YYYY-MM'`
 */
export function formatBusinessDateKey(
  date: Date,
  groupBy: BusinessDateGroupBy | string = 'day',
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): string {
  switch (groupBy) {
    case 'week':
      return formatBusinessDate(startOfBusinessWeek(date, timeZone), timeZone);
    case 'month': {
      const { year, month } = getBusinessDateParts(date, timeZone);
      return `${String(year).padStart(4, '0')}-${pad2(month)}`;
    }
    default:
      return formatBusinessDate(date, timeZone);
  }
}

/**
 * Returns the start of the business calendar day (`00:00:00.000` in `timeZone`)
 * shifted by `deltaDays` calendar days from `referenceDate`.
 */
export function addBusinessCalendarDays(
  referenceDate: Date = new Date(),
  deltaDays: number = 0,
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): Date {
  const { year, month, day } = getBusinessDateParts(referenceDate, timeZone);
  const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return zonedDateTimeToUtc(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
    0,
    0,
    0,
    0,
    timeZone,
  );
}

/**
 * Lists all business calendar date strings (`YYYY-MM-DD`) in `timeZone` from
 * `startDate` through `endDate` (inclusive).
 */
export function listBusinessDates(
  startDate: Date,
  endDate: Date,
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): string[] {
  if (startDate.getTime() > endDate.getTime()) {
    return [];
  }
  const startParts = getBusinessDateParts(startDate, timeZone);
  const endParts = getBusinessDateParts(endDate, timeZone);
  const startUtcMs = Date.UTC(
    startParts.year,
    startParts.month - 1,
    startParts.day,
  );
  const endUtcMs = Date.UTC(endParts.year, endParts.month - 1, endParts.day);
  const dayMs = 24 * 60 * 60 * 1000;
  const dates: string[] = [];

  for (let cursorMs = startUtcMs; cursorMs <= endUtcMs; cursorMs += dayMs) {
    const d = new Date(cursorMs);
    dates.push(
      `${String(d.getUTCFullYear()).padStart(4, '0')}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`,
    );
  }

  return dates;
}

/**
 * Returns the whole calendar day difference (`laterDate - earlierDate`)
 * evaluated in `timeZone`. Plain `YYYY-MM-DD` strings are interpreted as
 * calendar dates in `timeZone`; full ISO timestamps and `Date` instances are
 * converted to their calendar date in `timeZone`.
 */
export function diffBusinessCalendarDays(
  laterDate: Date | string,
  earlierDate: Date | string,
  timeZone: string = DEFAULT_BUSINESS_TIMEZONE,
): number {
  const laterInstant =
    typeof laterDate === 'string'
      ? startOfBusinessDay(laterDate, timeZone)
      : laterDate;
  const earlierInstant =
    typeof earlierDate === 'string'
      ? startOfBusinessDay(earlierDate, timeZone)
      : earlierDate;

  const laterParts = getBusinessDateParts(laterInstant, timeZone);
  const earlierParts = getBusinessDateParts(earlierInstant, timeZone);

  const laterUtcMs = Date.UTC(
    laterParts.year,
    laterParts.month - 1,
    laterParts.day,
  );
  const earlierUtcMs = Date.UTC(
    earlierParts.year,
    earlierParts.month - 1,
    earlierParts.day,
  );

  return Math.round((laterUtcMs - earlierUtcMs) / (24 * 60 * 60 * 1000));
}
