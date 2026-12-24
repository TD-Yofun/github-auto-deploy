/**
 * The signed-in user's contribution calendar (the graph on their profile), read from the HTML
 * fragment GitHub serves at `/users/<login>/contributions`.
 */
import { fetchHtml } from './github';

export interface ContributionDay {
  /** YYYY-MM-DD */
  date: string;
  count: number;
  /** GitHub's own 0–4 intensity bucket. */
  level: number;
}

export interface Contributions {
  /** "N contributions in the last year" as GitHub states it. */
  total: number;
  /** Oldest first. */
  days: ContributionDay[];
}

export interface ContributionStats {
  activeDays: number;
  longestStreak: number;
  /** Consecutive active days up to today (or yesterday, if today has none yet). */
  currentStreak: number;
  busiest: ContributionDay | null;
}

export const contributionsProfileUrl = (login: string): string => `https://github.com/${encodeURIComponent(login)}`;

const countOf = (tip: string): number => {
  const match = tip.match(/^([\d,]+)\s+contribution/i);
  return match ? Number(match[1].replace(/,/g, '')) : 0; // "No contributions on …"
};

export async function fetchContributions(login: string, year = ''): Promise<Contributions> {
  const range = year ? `?from=${year}-01-01&to=${year}-12-31` : '';
  const doc = await fetchHtml(`/users/${encodeURIComponent(login)}/contributions${range}`);
  const tips = new Map<string, string>();
  doc.querySelectorAll('tool-tip[for]').forEach((tip) => tips.set(tip.getAttribute('for')!, (tip.textContent ?? '').trim()));

  const days = [...doc.querySelectorAll<HTMLElement>('td.ContributionCalendar-day[data-date]')]
    .map((cell): ContributionDay => ({
      date: cell.dataset.date!,
      count: countOf(tips.get(cell.id) ?? ''),
      level: Math.min(4, Math.max(0, Number(cell.dataset.level) || 0)),
    }))
    .filter(day => !year || day.date.startsWith(year + '-'))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (days.length === 0) throw new Error('Unexpected GitHub page format');

  const headline = doc.querySelector('h2')?.textContent?.match(/([\d,]+)\s+contribution/i);
  const total = headline ? Number(headline[1].replace(/,/g, '')) : days.reduce((sum, d) => sum + d.count, 0);
  return { total, days };
}

const dayBefore = (date: string): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

export function contributionStats(days: ContributionDay[], today = new Date().toISOString().slice(0, 10)): ContributionStats {
  const active = days.filter((d) => d.count > 0);
  let longest = 0;
  let run = 0;
  let previous = '';
  for (const day of active) {
    run = previous && dayBefore(day.date) === previous ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day.date;
  }
  // The current streak may end yesterday: today has not necessarily happened yet.
  const set = new Set(active.map((d) => d.date));
  let cursor = set.has(today) ? today : dayBefore(today);
  let current = 0;
  while (set.has(cursor)) { current++; cursor = dayBefore(cursor); }
  const busiest = active.reduce<ContributionDay | null>((best, d) => (!best || d.count > best.count ? d : best), null);
  return { activeDays: active.length, longestStreak: longest, currentStreak: current, busiest };
}
