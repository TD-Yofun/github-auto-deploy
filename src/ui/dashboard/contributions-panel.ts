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
import { renderEmptyState } from './empty-state';
import type { CardController } from './pr-card';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; signIn: boolean }
  | { kind: 'ready'; data: Contributions };

const fmt = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const plural = (n: number, word: string): string => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

const CELL = 11;
const GAP = 3;

/** Weeks run Sunday → Saturday, one grid column each; leading blanks align the first day. */
function heatMap(days: ContributionDay[]): string {
  const lead = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const weeks = Math.ceil((lead + days.length) / 7);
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
    .map((m) => `<span style="left:${m.column * (CELL + GAP)}px">${m.text}</span>`);

  return `<div class="aad-heat-scroll" data-scroll>
    <div class="aad-heat" style="--cell:${CELL}px;--gap:${GAP}px;--weeks:${weeks}">
      <div class="aad-heat-months" aria-hidden="true">${labels.join('')}</div>
      <div class="aad-heat-main">
        <div class="aad-heat-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
        <div class="aad-heat-grid" role="img" aria-label="Contribution calendar for the last year">${blanks}${cells}</div>
      </div>
    </div>
  </div>
  <div class="aad-heat-legend" aria-hidden="true">Less ${[0, 1, 2, 3, 4].map((l) => `<i class="aad-heat-cell" data-level="${l}"></i>`).join('')} More</div>`;
}

function stats(days: ContributionDay[]): string {
  const s = contributionStats(days);
  const item = (value: string, label: string): string => `<div class="aad-stat"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;
  return `<div class="aad-stats">
    ${item(String(s.activeDays), 'active days')}
    ${item(plural(s.currentStreak, 'day'), 'current streak')}
    ${item(plural(s.longestStreak, 'day'), 'longest streak')}
    ${item(s.busiest ? plural(s.busiest.count, 'contribution') : '—', s.busiest ? `busiest day · ${fmt(s.busiest.date)}` : 'busiest day')}
  </div>`;
}

export function createContributionsPanel(): CardController {
  const el = document.createElement('div');
  el.className = 'aad-panel';
  let state: State = { kind: 'loading' };
  let generation = 0;

  const profile = (): string => { const login = getCurrentLogin(); return login ? contributionsProfileUrl(login) : 'https://github.com/'; };

  function body(): string {
    if (state.kind === 'loading') return '<div class="aad-empty">Loading…</div>';
    if (state.kind === 'error') {
      return renderEmptyState(state.signIn
        ? { icon: 'lock', title: 'Sign in to GitHub', message: 'Sign in to see your contributions.' }
        : { icon: 'alert', title: "Couldn't load contributions", message: state.message, danger: true });
    }
    return heatMap(state.data.days) + stats(state.data.days);
  }

  function render(): void {
    const summary = state.kind === 'ready' ? `${plural(state.data.total, 'contribution')} in the last year` : '';
    el.innerHTML = `<div class="aad-panel-bar">
      <span class="aad-hint">${summary}</span>
      <span class="aad-card-actions">
        <a class="aad-link" href="${esc(profile())}" target="_blank" rel="noopener">View profile</a>
        <button type="button" class="aad-icon-btn" data-refresh title="Refresh" aria-label="Refresh contributions" ${state.kind === 'loading' ? 'disabled' : ''}>↻</button>
      </span>
    </div><div class="aad-panel-body">${body()}</div>`;
    // The newest weeks are on the right: start there when the graph is wider than the panel.
    const scroll = el.querySelector<HTMLElement>('[data-scroll]');
    if (scroll) scroll.scrollLeft = scroll.scrollWidth;
  }

  async function refresh(): Promise<void> {
    const run = ++generation;
    state = { kind: 'loading' };
    render();
    try {
      const login = getCurrentLogin();
      if (!login) throw new LoginRequiredError();
      const data = await fetchContributions(login);
      if (run !== generation) return;
      state = { kind: 'ready', data };
    } catch (error) {
      if (run !== generation) return;
      state = { kind: 'error', message: (error as Error).message || 'Unable to load contributions', signIn: error instanceof LoginRequiredError };
    }
    render();
    // The scroll area only has a width once it is laid out (and visible).
    requestAnimationFrame(() => { const scroll = el.querySelector<HTMLElement>('[data-scroll]'); if (scroll) scroll.scrollLeft = scroll.scrollWidth; });
  }

  el.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('[data-refresh]')) void refresh();
  });
  render();
  return { el, refresh };
}
