import { getFavorites, hasTag, isFavorite, parseRepository } from '../../core/favorites';
import { LoginRequiredError } from '../../core/github';
import { getCurrentLogin, getOrganizations } from '../../core/organizations';
import { searchRepositories, type RepositoryHit } from '../../core/repo-search';
import { getSsoOrganizations } from '../../core/sso';
import { esc, renderMarked } from '../../utils/helpers';
import { ICON_PIN, ICON_REPO, ICON_SEARCH } from '../icons';
import { renderEmptyState } from './empty-state';
import { togglePin } from './pin';
import { renderSsoNotice } from './sso-notice';

export function createSearchBox(
  getOrganizationSetting: () => string, tag: () => string | null, signal: AbortSignal,
) {
  const el = document.createElement('div');
  el.className = 'aad-search';
  el.innerHTML = `<span class="aad-search-icon" aria-hidden="true">${ICON_SEARCH}</span>
    <input class="aad-input aad-search-input" type="search" role="combobox" aria-expanded="false"
      aria-controls="aad-search-results" aria-label="Find or pin a repository" title="Find or pin a repository (Alt+K)"
      aria-keyshortcuts="Alt+K" placeholder="Find or pin a repository…" autocomplete="off" spellcheck="false">`;
  const input = el.querySelector('input')!;
  const results = document.createElement('div');
  results.id = 'aad-search-results';
  results.setAttribute('role', 'listbox');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  let remote: RepositoryHit[] = [];
  let names: string[] = [];
  let message = '';
  let notice = '';
  let active = 0;

  function render(): void {
    const query = input.value.trim();
    results.hidden = !query;
    input.setAttribute('aria-expanded', String(!!query));
    input.removeAttribute('aria-activedescendant');
    if (!query) { results.replaceChildren(); names = []; return; }
    const candidate = parseRepository(query);
    const current = tag();
    const local = getFavorites().filter(name => (!current || hasTag(name, current)) &&
      name.toLowerCase().includes((candidate || query).toLowerCase()));
    const matches = new Map(local.map(name => [name.toLowerCase(), name]));
    const hits = new Map(remote.map(hit => [hit.fullName.toLowerCase(), hit]));
    for (const [id, hit] of hits) {
      if (matches.has(id)) continue;
      if (current && isFavorite(hit.fullName) && !hasTag(hit.fullName, current)) continue;
      matches.set(id, hit.fullName);
    }
    if (candidate && isFavorite(candidate)) matches.set(candidate.toLowerCase(), candidate);
    names = [...matches.values()];
    if (active >= names.length) active = 0;
    const add = candidate && !isFavorite(candidate);
    const hint = add ? `Press Enter to pin ${candidate}${current ? ` with tag “${current}”` : ''}.` : '';
    const rows = names.map((name, i) => {
      const pinned = isFavorite(name);
      const hit = hits.get(name.toLowerCase());
      const detail = hit ? [hit.archived && 'Archived', !hit.isPublic && 'Private', hit.language].filter(Boolean).join(' · ') : '';
      const action = pinned ? 'Unpin' : 'Pin';
      return `<div class="aad-hit${active === i ? ' is-active' : ''}" id="aad-hit-${i}" role="option" aria-selected="${active === i}">
        <span class="aad-row-icon aad-hit-icon" aria-hidden="true">${ICON_REPO}</span>
        <a class="aad-hit-main" href="https://github.com/${esc(name)}" target="_blank" rel="noopener">
          <span class="aad-hit-name">${hit ? renderMarked(hit.nameMarked) : esc(name)}</span>
          ${hit?.descriptionMarked ? `<span class="aad-hit-desc">${renderMarked(hit.descriptionMarked)}</span>` : ''}
          ${detail ? `<span class="aad-hit-lang">${esc(detail)}</span>` : ''}
        </a>
        <button type="button" class="aad-icon-btn aad-pin${pinned ? ' is-on' : ''}" data-pin="${esc(name)}"
          aria-pressed="${pinned}" title="${action} ${esc(name)}">${ICON_PIN}</button>
      </div>`;
    }).join('');
    const status = hint || message;
    const summary = status ? `<div class="aad-hint" role="status">${esc(status)}</div>` : '';
    const empty = !rows && !status ? renderEmptyState({
      icon: 'search', title: 'No repositories found', message: 'Try another name or enter owner/repo to pin it.',
    }) : '';
    results.innerHTML = summary + rows + empty + notice;
    if (names.length) input.setAttribute('aria-activedescendant', `aad-hit-${active}`);
  }

  async function run(query: string, runId: number): Promise<void> {
    try {
      const orgs = await getOrganizations(getOrganizationSetting());
      if (runId !== generation) return;
      const login = getCurrentLogin();
      if (!orgs.length && !login) throw new Error('No organization found. Set one in the settings.');
      const result = await searchRepositories(orgs, query, login);
      if (runId !== generation) return;
      remote = result.hits.slice(0, 10);
      message = '';
      notice = renderSsoNotice(getSsoOrganizations().filter(o =>
        result.ssoBlocked.some(l => l.toLowerCase() === o.login.toLowerCase())), true);
    } catch (error) {
      if (runId !== generation) return;
      message = error instanceof LoginRequiredError ? 'Sign in to GitHub to search' : (error as Error).message;
    }
    render();
  }

  function reset(): void {
    clearTimeout(timer);
    if (results.parentElement) results.parentElement.scrollTop = 0;
    const runId = ++generation;
    const query = input.value.trim();
    remote = [];
    active = 0;
    notice = message = '';
    // Never send a pasted URL (possibly containing private query parameters) to search.
    if (query && !parseRepository(query) && !/^https?:/i.test(query)) {
      message = 'Searching…';
      timer = setTimeout(() => void run(query, runId), 250);
    }
    render();
  }

  input.addEventListener('input', reset);
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (input.value) { input.value = ''; reset(); } else input.blur();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!names.length) return;
      event.preventDefault();
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + names.length) % names.length;
      render();
      results.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (event.repeat) return;
      const candidate = parseRepository(input.value);
      if (candidate && !isFavorite(candidate)) {
        void togglePin(candidate, tag());
        input.value = '';
        reset();
      } else if (candidate || names[active]) {
        window.open('https://github.com/' + (candidate || names[active]), '_blank', 'noopener');
      }
    }
  });
  results.addEventListener('click', event => {
    const pin = (event.target as HTMLElement).closest<HTMLElement>('[data-pin]')?.dataset.pin;
    if (pin) void togglePin(pin, tag());
  });
  signal.addEventListener('abort', () => { generation++; clearTimeout(timer); });
  return { el, results, input, render, reset };
}
