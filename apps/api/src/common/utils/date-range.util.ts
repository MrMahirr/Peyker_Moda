export const DEFAULT_BUSINESS_TIMEZONE = 'Europe/Istanbul';

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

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

/**
 * Returns the offset in milliseconds (localWallTimeAsUtc - utcEpoch) for a
 * given UTC instant in the target IANA timezone.
 */
function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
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

  const localAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const utcWithoutMs =
    date.getTime() - (((date.getTime() % 1000) + 1000) % 1000);
  return localAsUtcMs - utcWithoutMs;
}

/**
 * Converts wall-clock date/time components in `timeZone` to the corresponding
 * UTC Date instant. Performs a second-pass offset check to handle DST edges.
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
  return new Date(candidate);
}

export interface DateRangeFilter {
  gte?: Date;
  lte?: Date;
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
    return new Date(dateStr);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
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
    return new Date(dateStr);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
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
