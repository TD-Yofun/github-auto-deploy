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
import { renderEmptyState } from './empty-state';
import { togglePin } from './pin';
import type { CardController } from './pr-card';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; signIn: boolean }
  | { kind: 'ready'; items: StarredRepository[] };

export function createStarredPanel(options: { onCount?: (count: number | null) => void } = {}): CardController {
  const el = document.createElement('div');
  el.className = 'aad-panel';
  let state: State = { kind: 'loading' };
  let generation = 0;
  let loaded = false;

  const viewAll = (): string => { const login = getCurrentLogin(); return login ? starredViewAllUrl(login) : 'https://github.com/stars'; };

  const rowHtml = (repo: StarredRepository): string => {
    const pinned = isFavorite(repo.fullName);
    const meta = [repo.language, repo.stars ? `★ ${repo.stars}` : '', repo.updatedAt ? `updated ${timeAgo(repo.updatedAt)}` : ''].filter(Boolean).map(esc).join(' · ');
    return `<li class="aad-pr-row aad-starred-row">
      <span class="aad-row-icon" aria-hidden="true">${ICON_STAR}</span>
      <a class="aad-pr-title" href="${esc(repo.url)}" title="${esc(repo.fullName)}" target="_blank" rel="noopener"><span class="aad-fav-owner">${esc(repo.owner)}/</span>${esc(repo.name)}</a>
      ${repo.description ? `<div class="aad-pr-meta" title="${esc(repo.description)}">${esc(repo.description)}</div>` : ''}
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
    options.onCount?.(null); // a count would only be the size of this page
    el.innerHTML = `<div class="aad-panel-bar">
      <span class="aad-hint">${state.kind === 'ready' && state.items.length ? 'Your GitHub stars' : ''}</span>
      <span class="aad-card-actions">
        <a class="aad-link" href="${esc(viewAll())}" target="_blank" rel="noopener">View all</a>
        <button type="button" class="aad-icon-btn" data-refresh title="Refresh" aria-label="Refresh starred repositories" ${state.kind === 'loading' ? 'disabled' : ''}>↻</button>
      </span>
    </div><div class="aad-panel-body">${body()}</div>`;
  }

  async function refresh(): Promise<void> {
    const run = ++generation;
    loaded = true;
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
  subscribeFavorites(() => { if (loaded && state.kind === 'ready') render(); });
  render();
  return { el, refresh };
}
