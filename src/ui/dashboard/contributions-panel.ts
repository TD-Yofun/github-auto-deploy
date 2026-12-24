/**
 * Workspace panel with the signed-in user's contribution graph for the last year: the same heat map
 * as the profile page, plus a few numbers (active days, streaks, busiest day).
 */
import {
  contributionStats, contributionsProfileUrl, fetchContributions,
  type ContributionDay, type Contributions,
} from '../../core/contributions';
import { LoginRequiredError } from '../../core/github';
import { getCurrentLogin } from '../../core/organizations';
import { esc } from '../../utils/helpers';
import { choiceMenu } from '../settings-controls';
import { renderEmptyState } from './empty-state';
import type { CardController } from './pr-card';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; signIn: boolean }
  | { kind: 'ready'; data: Contributions };

const fmt = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const plural = (n: number, word: string): string => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

/** Weeks run Sunday → Saturday, one grid column each; leading blanks align the first day. */
function heatMap(days: ContributionDay[], year: string): string {
  const lead = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const weeks = Math.max(year ? 53 : 0, Math.ceil((lead + days.length) / 7));
  const blanks = Array.from({ length: lead }, () => '<i class="aad-heat-cell is-blank"></i>').join('');
  const cells = days.map((d) =>
    `<i class="aad-heat-cell" data-level="${d.level}" title="${d.count === 0 ? 'No contributions' : plural(d.count, 'contribution')} on ${fmt(d.date)}"></i>`).join('');

  // A month label sits above the first week that starts in that month. When two labels would touch
  // (the first, partial month is followed right away by the next one) the earlier one gives way.
  const marks: { column: number; text: string }[] = [];
  let lastMonth = -1;
  days.forEach((d, i) => {
    if ((lead + i) % 7 !== 0 && i !== 0) return;
    const date = new Date(`${d.date}T00:00:00Z`);
    if (date.getUTCMonth() === lastMonth) return;
    lastMonth = date.getUTCMonth();
    marks.push({ column: Math.floor((lead + i) / 7), text: date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }) });
  });
  const labels = marks
    .filter((m, i) => i === marks.length - 1 ? m.column <= weeks - 2 : marks[i + 1].column - m.column >= 3)
    .map((m) => `<span style="grid-column:${m.column + 1} / span 2">${m.text}</span>`);

  return `<div class="aad-heat-scroll">
    <div class="aad-heat" style="--weeks:${weeks}">
      <div class="aad-heat-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
      <div class="aad-heat-main">
        <div class="aad-heat-months" aria-hidden="true">${labels.join('')}</div>
        <div class="aad-heat-grid" role="img" aria-label="Contribution calendar for ${year || 'the last year'}">${blanks}${cells}</div>
      </div>
    </div>
  </div>
  <div class="aad-heat-legend" aria-hidden="true">Less ${[0, 1, 2, 3, 4].map((l) => `<i class="aad-heat-cell" data-level="${l}"></i>`).join('')} More</div>`;
}

function stats(days: ContributionDay[], year: string): string {
  const historical = year && Number(year) < new Date().getFullYear();
  const s = contributionStats(days, historical ? year + '-12-31' : undefined);
  const item = (value: string, label: string): string => `<div class="aad-stat"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;
  return `<div class="aad-stats">
    ${item(String(s.activeDays), 'active days')}
    ${item(plural(s.currentStreak, 'day'), historical ? 'year-end streak' : 'current streak')}
    ${item(plural(s.longestStreak, 'day'), 'longest streak')}
    ${item(s.busiest ? plural(s.busiest.count, 'contribution') : '—', s.busiest ? `busiest day · ${fmt(s.busiest.date)}` : 'busiest day')}
  </div>`;
}

export function createContributionsPanel(): CardController {
  const el = document.createElement('div');
  el.className = 'aad-panel';
  let state: State = { kind: 'loading' };
  let generation = 0;
  let year = '';
  const years: Record<string, string> = { '': 'Last 12 months' };
  for (let y = new Date().getFullYear(); y >= 2008; y--) years['y' + y] = String(y);
  const cache = new Map<string, Contributions>();
  const bar = document.createElement('div');
  bar.className = 'aad-panel-bar';
  bar.innerHTML = '<div class="aad-choice"></div><span class="aad-hint"></span>';
  el.append(bar);
  const content = document.createElement('div');
  content.className = 'aad-panel-body';
  el.append(content);
  choiceMenu(bar.querySelector<HTMLElement>('.aad-choice')!, 'aad-year', 'Contribution period', years, '', value => {
    year = value.slice(1);
    void loadPeriod();
  });

  const profile = (): string => { const login = getCurrentLogin(); return login ? contributionsProfileUrl(login) : 'https://github.com/'; };

  function body(): string {
    if (state.kind === 'loading') return '<div class="aad-empty">Loading…</div>';
    if (state.kind === 'error') {
      return renderEmptyState(state.signIn
        ? { icon: 'lock', title: 'Sign in to GitHub', message: 'Sign in to see your contributions.' }
        : { icon: 'alert', title: "Couldn't load contributions", message: state.message, danger: true });
    }
    return heatMap(state.data.days, year) + stats(state.data.days, year);
  }

  function render(): void {
    bar.querySelector('.aad-hint')!.textContent = state.kind === 'ready' ? plural(state.data.total, 'contribution') : '';
    bar.querySelector('.aad-card-actions')?.remove();
    bar.insertAdjacentHTML('beforeend', `<span class="aad-card-actions">
      <a class="aad-link" href="${esc(profile())}${year ? `?tab=overview&from=${year}-01-01&to=${year}-12-31` : ''}" target="_blank" rel="noopener">View profile</a>
      <button type="button" class="aad-icon-btn" data-refresh title="Refresh" aria-label="Refresh contributions" ${state.kind === 'loading' ? 'disabled' : ''}>↻</button>
    </span>`);
    content.innerHTML = body();
  }

  async function loadPeriod(): Promise<void> {
    const run = ++generation;
    const cached = cache.get(year);
    if (cached) {
      state = { kind: 'ready', data: cached };
      render();
      return;
    }
    state = { kind: 'loading' };
    render();
    try {
      const login = getCurrentLogin();
      if (!login) throw new LoginRequiredError();
      const data = await fetchContributions(login, year);
      if (run !== generation) return;
      cache.set(year, data);
      state = { kind: 'ready', data };
    } catch (error) {
      if (run !== generation) return;
      state = { kind: 'error', message: (error as Error).message || 'Unable to load contributions', signIn: error instanceof LoginRequiredError };
    }
    render();
  }

  function refresh(): Promise<void> {
    cache.clear();
    return loadPeriod();
  }

  el.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('[data-refresh]')) void refresh();
  });
  render();
  return { el, refresh };
}
