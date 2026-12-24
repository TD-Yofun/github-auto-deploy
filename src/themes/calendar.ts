export interface Schedule {
  name: string;
  date: [month: number, day: number] | 'lunarNewYear';
}

// First day of the lunar year, per the Hong Kong Observatory's conversion
// tables (https://www.hko.gov.hk/en/gts/time/conversion.htm). Some versions
// of ICU put the start of 2027 and 2030 a day off. No network access needed.
const newYear: Record<number, string> = {
  2024: '02-10', 2025: '01-29', 2026: '02-17', 2027: '02-06', 2028: '01-26',
  2029: '02-13', 2030: '02-03', 2031: '01-23', 2032: '02-11', 2033: '01-31',
  2034: '02-19', 2035: '02-08', 2036: '01-28', 2037: '02-15', 2038: '02-04',
  2039: '01-24', 2040: '02-12',
};

const DAY = 86_400_000;

function lunarNewYear(year: number): number {
  if (newYear[year]) return Date.parse(`${year}-${newYear[year]}T00:00:00Z`);
  const lunar = new Intl.DateTimeFormat('en-US-u-ca-chinese', {
    timeZone: 'UTC', month: 'numeric', day: 'numeric',
  });
  if (lunar.resolvedOptions().calendar !== 'chinese') return NaN;
  // Outside the bundled years, locate the first day between Jan 21 and Feb 20.
  for (let day = Date.UTC(year, 0, 21); day <= Date.UTC(year, 1, 20); day += DAY) {
    if (lunar.format(day) === '1/1') return day;
  }
  return NaN;
}

export function matchesSchedule(schedule: Schedule, date: Date): boolean {
  // Compare local calendar dates as UTC midnights so DST cannot shift the range.
  const year = date.getFullYear();
  const today = Date.UTC(year, date.getMonth(), date.getDate());
  const withinWeek = (holiday: number) => Math.abs(today - holiday) <= 7 * DAY;
  if (schedule.date === 'lunarNewYear') return withinWeek(lunarNewYear(year));

  // A holiday near New Year can also cover dates in the adjacent year.
  const [month, day] = schedule.date;
  return [year, year - 1, year + 1].some(y => withinWeek(Date.UTC(y, month - 1, day)));
}
