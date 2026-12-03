export interface DateRange {
  startDate: string;
  endDate: string;
}

function formatLocalDate(year: number, monthIndex: number, day: number): string {
  const yyyy = String(year).padStart(4, '0');
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getMonthRange(referenceDate: Date = new Date()): DateRange {
  const year = referenceDate.getFullYear();
  const monthIndex = referenceDate.getMonth();
  const lastDayOfMonth = new Date(year, monthIndex + 1, 0).getDate();

  return {
    startDate: formatLocalDate(year, monthIndex, 1),
    endDate: formatLocalDate(year, monthIndex, lastDayOfMonth),
  };
}
