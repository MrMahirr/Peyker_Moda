export interface DateRange {
  startDate: string;
  endDate: string;
}

function formatLocalDateParts(year: number, monthIndex: number, day: number): string {
  const yyyy = String(year).padStart(4, '0');
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatLocalDate(date: Date = new Date()): string {
  return formatLocalDateParts(date.getFullYear(), date.getMonth(), date.getDate());
}

export function getWeekToDateRange(referenceDate: Date = new Date()): DateRange {
  const firstDay = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  const dayOfWeek = firstDay.getDay();
  firstDay.setDate(firstDay.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1));

  return {
    startDate: formatLocalDate(firstDay),
    endDate: formatLocalDate(referenceDate),
  };
}

export function getMonthToDateRange(referenceDate: Date = new Date()): DateRange {
  return {
    startDate: formatLocalDateParts(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      1,
    ),
    endDate: formatLocalDate(referenceDate),
  };
}

export function getMonthRange(referenceDate: Date = new Date()): DateRange {
  const year = referenceDate.getFullYear();
  const monthIndex = referenceDate.getMonth();
  const lastDayOfMonth = new Date(year, monthIndex + 1, 0).getDate();

  return {
    startDate: formatLocalDateParts(year, monthIndex, 1),
    endDate: formatLocalDateParts(year, monthIndex, lastDayOfMonth),
  };
}
