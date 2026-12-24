/**
 * Workspace panel with the repositories the user starred on GitHub (latest page). Each row can be
 * pinned to the dashboard's own Pinned list in one click.
 */
import { isFavorite, subscribeFavorites } from '../../core/favorites';
import { LoginRequiredError } from '../../core/github';
import { getCurrentLogin } from '../../core/organizations';
import { fetchStarred, starredViewAllUrl, type StarredRepository } from '../../core/starred';
import { esc, timeAgo } from '../../utils/helpers';
import { ICON_PIN, ICON_STAR } from '../icons';
import { createFilters } from './filters';
import { choiceMenu } from '../settings-controls';
import { renderEmptyState } from './empty-state';
import { togglePin } from './pin';
import type { CardController } from './pr-card';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; signIn: boolean }
  | { kind: 'ready'; items: StarredRepository[] };

export function createStarredPanel(options: { signal: AbortSignal }): CardController {
  const el = document.createElement('div');
  el.className = 'aad-panel';
  let state: State = { kind: 'loading' };
  let generation = 0;
  let language = '';
  const filters = createFilters(el, [['recent', 'Recently updated']]);

  const viewAll = (): string => { const login = getCurrentLogin(); return login ? starredViewAllUrl(login) : 'https://github.com/stars'; };

  const rowHtml = (repo: StarredRepository): string => {
    const pinned = isFavorite(repo.fullName);
    const meta = [repo.language, repo.stars ? `★ ${repo.stars}` : '', repo.updatedAt ? `updated ${timeAgo(repo.updatedAt)}` : ''].filter(Boolean).map(esc).join(' · ');
    return `<li class="aad-pr-row aad-starred-row" data-groups="${Date.parse(repo.updatedAt) >= Date.now() - 7 * 864e5 ? 'recent' : ''}">
      <span class="aad-row-icon" aria-hidden="true">${ICON_STAR}</span>
      <a class="aad-pr-title" href="${esc(repo.url)}" title="${esc(repo.fullName)}" target="_blank" rel="noopener"><span class="aad-fav-owner">${esc(repo.owner)}/</span>${esc(repo.name)}</a>
      ${repo.description ? `<div class="aad-pr-meta" title="${esc(repo.description).replace(/"/g, '&quot;')}">${esc(repo.description)}</div>` : ''}
      ${meta ? `<div class="aad-pr-meta">${meta}</div>` : ''}
      <button type="button" class="aad-icon-btn aad-pin${pinned ? ' is-on' : ''}" data-pin="${esc(repo.fullName)}" aria-pressed="${pinned}" title="${pinned ? 'Unpin from the dashboard' : 'Pin to the dashboard'}" aria-label="${pinned ? 'Unpin' : 'Pin'} ${esc(repo.fullName)}">${ICON_PIN}</button>
    </li>`;
  };

  function body(): string {
    if (state.kind === 'loading') return '<div class="aad-empty">Loading…</div>';
    if (state.kind === 'error') {
      return renderEmptyState(state.signIn
        ? { icon: 'lock', title: 'Sign in to GitHub', message: 'Sign in to see your starred repositories.' }
        : { icon: 'alert', title: "Couldn't load stars", message: state.message, danger: true });
    }
    if (state.items.length === 0) return renderEmptyState({ icon: 'star', title: 'No starred repositories', message: 'Repositories you star on GitHub show up here.' });
    return `<ul class="aad-list">${state.items.map(rowHtml).join('')}</ul>
      <div class="aad-hint aad-hint--center">Showing ${state.items.length} · <a class="aad-link" href="${esc(viewAll())}" target="_blank" rel="noopener">View all stars</a></div>`;
  }

  function render(): void {
    const items = state.kind === 'ready' ? state.items : [];
    el.innerHTML = `<div class="aad-panel-bar">
      ${items.length ? filters.buttons(items.length) : ''}
      <span class="aad-card-actions">
        <a class="aad-link" href="${esc(viewAll())}" target="_blank" rel="noopener">View all</a>
        <button type="button" class="aad-icon-btn" data-refresh title="Refresh" aria-label="Refresh starred repositories" ${state.kind === 'loading' ? 'disabled' : ''}>↻</button>
      </span>
    </div><div class="aad-panel-body">${body()}</div>`;
    if (!items.length) return;
    const languages = [...new Set(items.map(item => item.language).filter(Boolean))].sort();
    if (!languages.includes(language)) language = '';
    const group = el.querySelector<HTMLElement>('.aad-filters')!;
    const recent = group.querySelector<HTMLElement>('[data-filter="recent"]')!;
    recent.title = 'Updated in the last 7 days';
    const host = document.createElement('div');
    host.className = 'aad-choice';
    recent.before(host);
    function menu(): void {
      const choices = Object.fromEntries([['', 'Language'], ...languages.map(l => [l, l])]);
      choiceMenu(host, 'aad-language', 'Filter by language', choices, language, value => {
        language = value;
        filters.apply();
      });
    }
    if (languages.length) menu();
    filters.setExtra(index => !language || items[index].language === language, () => !!language, () => {
      if (language) { language = ''; menu(); }
    });
    filters.apply();
  }

  async function refresh(): Promise<void> {
    const run = ++generation;

    state = { kind: 'loading' };
    render();
    try {
      const login = getCurrentLogin();
      if (!login) throw new LoginRequiredError();
      const items = await fetchStarred(login);
      if (run !== generation) return;
      state = { kind: 'ready', items };
    } catch (error) {
      if (run !== generation) return;
      state = { kind: 'error', message: (error as Error).message || 'Unable to load stars', signIn: error instanceof LoginRequiredError };
    }
    render();
  }

  el.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (target.closest('[data-refresh]')) { void refresh(); return; }
    const pin = target.closest<HTMLElement>('[data-pin]')?.dataset.pin;
    if (pin) void togglePin(pin);
  });
  // Pinning elsewhere (search, the Pinned list) must show here too, without another request.
  options.signal.addEventListener('abort', subscribeFavorites(() => {
    el.querySelectorAll<HTMLButtonElement>('[data-pin]').forEach(button => {
      const name = button.dataset.pin!;
      const pinned = isFavorite(name);
      button.classList.toggle('is-on', pinned);
      button.setAttribute('aria-pressed', String(pinned));
      button.title = pinned ? 'Unpin from the dashboard' : 'Pin to the dashboard';
      button.setAttribute('aria-label', (pinned ? 'Unpin ' : 'Pin ') + name);
    });
  }));
  render();
  return { el, refresh, resetFilters: filters.reset };
}
