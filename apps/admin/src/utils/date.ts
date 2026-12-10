export interface DateRange {
  startDate: string;
  endDate: string;
}

export const BUSINESS_TIME_ZONE = import.meta.env.VITE_BUSINESS_TIMEZONE || 'Europe/Istanbul';

type DateFormat = 'date' | 'dateTime' | 'time' | 'parts';
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(format: DateFormat, options?: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const defaults: Record<DateFormat, Intl.DateTimeFormatOptions> = {
    date: { day: '2-digit', month: '2-digit', year: 'numeric' },
    dateTime: { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' },
    time: { hour: '2-digit', minute: '2-digit' },
    parts: { year: 'numeric', month: '2-digit', day: '2-digit' },
  };
  const formatterOptions = { ...(options ?? defaults[format]), timeZone: BUSINESS_TIME_ZONE };
  const key = JSON.stringify([format, formatterOptions]);
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('tr-TR', formatterOptions);
    formatterCache.set(key, formatter);
  }
  return formatter;
}

type DateInput = Date | string | number;
const toDate = (value: DateInput): Date => value instanceof Date ? value : new Date(value);

export function formatDate(value: DateInput, options?: Intl.DateTimeFormatOptions): string {
  const date = toDate(value);
  return Number.isNaN(date.getTime()) ? '' : getFormatter('date', options).format(date);
}

export function formatDateTime(value: DateInput, options?: Intl.DateTimeFormatOptions): string {
  const date = toDate(value);
  return Number.isNaN(date.getTime()) ? '' : getFormatter('dateTime', options).format(date);
}

export function formatTime(value: DateInput, options?: Intl.DateTimeFormatOptions): string {
  const date = toDate(value);
  return Number.isNaN(date.getTime()) ? '' : getFormatter('time', options).format(date);
}

export function formatBusinessDateParts(year: number, monthIndex: number, day: number): string {
  const yyyy = String(year).padStart(4, '0');
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatLocalDate(date: Date = new Date()): string {
  const parts = getFormatter('parts').formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function getBusinessDateParts(date: Date = new Date()): { year: number; month: number; day: number } {
  const [year, month, day] = formatLocalDate(date).split('-').map(Number);
  return { year, month, day };
}

export function getBusinessYearMonth(date: Date = new Date()): { year: number; month: number } {
  const { year, month } = getBusinessDateParts(date);
  return { year, month: month - 1 };
}

export function toBusinessDateTimeInputValue(date: Date): string {
  const parts = getFormatter('dateTime', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

export function businessDateTimeInputToIso(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return new Date(value).toISOString();
  const [, y, m, d, h, min] = match;
  const target = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(h), Number(min));
  let timestamp = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = getFormatter('dateTime', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(timestamp));
    const fields = Object.fromEntries(parts.map(({ type, value: part }) => [type, Number(part)]));
    const displayed = Date.UTC(fields.year, fields.month - 1, fields.day, fields.hour, fields.minute);
    const adjustment = target - displayed;
    timestamp += adjustment;
    if (adjustment === 0) break;
  }
  return new Date(timestamp).toISOString();
}

export function getWeekToDateRange(referenceDate: Date = new Date()): DateRange {
  const { year, month, day } = getBusinessDateParts(referenceDate);
  const firstDay = new Date(Date.UTC(year, month - 1, day));
  const dayOfWeek = firstDay.getUTCDay();
  firstDay.setUTCDate(firstDay.getUTCDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1));

  return {
    startDate: formatBusinessDateParts(firstDay.getUTCFullYear(), firstDay.getUTCMonth(), firstDay.getUTCDate()),
    endDate: formatLocalDate(referenceDate),
  };
}

export function getMonthToDateRange(referenceDate: Date = new Date()): DateRange {
  const { year, month } = getBusinessDateParts(referenceDate);
  return {
    startDate: formatBusinessDateParts(year, month - 1, 1),
    endDate: formatLocalDate(referenceDate),
  };
}

export function getMonthRange(referenceDate: Date = new Date()): DateRange {
  const { year, month } = getBusinessDateParts(referenceDate);
  const monthIndex = month - 1;
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return {
    startDate: formatBusinessDateParts(year, monthIndex, 1),
    endDate: formatBusinessDateParts(year, monthIndex, lastDayOfMonth),
  };
}
