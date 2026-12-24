/**
 * Workspace panel with the open issues that concern me: assigned to me first, then the ones I
 * opened. Like the pull request panels it has no title of its own (the dashboard tab carries it).
 */
import { LoginRequiredError } from '../../core/github';
import { ISSUE_LIMIT, fetchIssues, issuesViewAllUrl, type Issue } from '../../core/issues';
import { getSsoOrganizations } from '../../core/sso';
import { esc, timeAgo } from '../../utils/helpers';
import { ICON_ISSUE } from '../icons';
import { createFilters } from './filters';
import { renderEmptyState } from './empty-state';
import type { CardController } from './pr-card';

interface Options {
  onCount?: (count: number | null) => void;
}

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; signIn: boolean }
  | { kind: 'ready'; items: Issue[]; total: number };

const MAX_LABELS = 3;
const attr = (value: string): string => esc(value).replace(/"/g, '&quot;');

export function createIssuePanel(options: Options = {}): CardController {
  const el = document.createElement('div');
  el.className = 'aad-panel';
  let state: State = { kind: 'loading' };
  let generation = 0;

  const filters = createFilters(el, [['assigned', 'Assigned'], ['created', 'Created']], ISSUE_LIMIT);
  const rowHtml = (issue: Issue): string => {
    const age = timeAgo(issue.updatedAt || issue.createdAt || '');
    const timestamp = age ? ` · ${issue.updatedAt ? 'updated' : 'opened'} ${age}` : '';
    const labels = issue.labels.slice(0, MAX_LABELS).map((l) => `<span class="aad-chip aad-chip--muted">${esc(l)}</span>`).join('');
    const more = issue.labels.length > MAX_LABELS ? `<span class="aad-chip aad-chip--muted" title="${attr(issue.labels.slice(MAX_LABELS).join(', '))}">+${issue.labels.length - MAX_LABELS}</span>` : '';
    return `<li class="aad-pr-row" data-groups="${issue.relation}">
      <span class="aad-row-icon aad-row-icon--open" title="Open issue">${ICON_ISSUE}</span>
      <a class="aad-pr-title" href="${attr(issue.url)}" title="${attr(issue.title)}" target="_blank" rel="noopener">${esc(issue.title)}</a>
      <div class="aad-pr-meta">${esc(issue.owner)}/${esc(issue.repo)} #${esc(issue.number)}${timestamp}${issue.comments ? ` · ${issue.comments} ${issue.comments === 1 ? 'comment' : 'comments'}` : ''}</div>
      <div class="aad-chips"><span class="aad-chip aad-chip--${issue.relation === 'assigned' ? 'attention' : 'muted'}">${issue.relation === 'assigned' ? 'Assigned to you' : 'Created by you'}</span>${labels}${more}</div>
    </li>`;
  };

  function body(): string {
    if (state.kind === 'loading') return '<div class="aad-empty">Loading…</div>';
    if (state.kind === 'error') {
      return renderEmptyState(state.signIn
        ? { icon: 'lock', title: 'Sign in to GitHub', message: 'Sign in to see your issues.' }
        : { icon: 'alert', title: "Couldn't load issues", message: state.message, danger: true });
    }
    if (state.items.length === 0) {
      const hidden = getSsoOrganizations().map((o) => o.name);
      if (hidden.length) {
        return renderEmptyState({ icon: 'lock', title: 'Some issues may be hidden', message: `Private ${hidden.join(', ')} issues stay hidden until you authorize SSO.` });
      }
      return renderEmptyState({ icon: 'check', title: 'No open issues', message: 'Nothing is assigned to you, and you have no open issues you created.' });
    }
    const shown = Math.min(state.items.length, ISSUE_LIMIT);
    const more = state.total > shown
      ? `<div class="aad-hint aad-hint--center">Showing ${shown} of ${state.total} · <a class="aad-link" href="${esc(issuesViewAllUrl())}" target="_blank" rel="noopener">View all</a></div>` : '';
    return `<ul class="aad-list">${state.items.map(rowHtml).join('')}</ul>${more}`;
  }

  function render(): void {
    options.onCount?.(state.kind === 'ready' ? state.total : null);
    el.innerHTML = `<div class="aad-panel-bar">
      ${state.kind === 'ready' && state.items.length ? filters.buttons(state.total) : ''}
      <span class="aad-card-actions">
        <a class="aad-link" href="${esc(issuesViewAllUrl())}" target="_blank" rel="noopener">View all</a>
        <button type="button" class="aad-icon-btn" data-refresh title="Refresh" aria-label="Refresh issues" ${state.kind === 'loading' ? 'disabled' : ''}>↻</button>
      </span>
    </div><div class="aad-panel-body">${body()}</div>`;
    filters.apply();
  }

  async function refresh(): Promise<void> {
    const run = ++generation;
    state = { kind: 'loading' };
    render();
    try {
      const { items, total } = await fetchIssues();
      if (run !== generation) return;
      state = { kind: 'ready', items, total };
    } catch (error) {
      if (run !== generation) return;
      state = { kind: 'error', message: (error as Error).message || 'Unable to load issues', signIn: error instanceof LoginRequiredError };
    }
    render();
  }

  el.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('[data-refresh]')) void refresh();
  });
  render();
  return { el, refresh, resetFilters: filters.reset };
}
