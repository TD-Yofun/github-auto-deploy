import { getFavorites, groupByOwner, hasTag, isFavorite, parseRepository } from '../../core/favorites';
import { LoginRequiredError } from '../../core/github';
import { getCurrentLogin, getOrganizations } from '../../core/organizations';
import { searchRepositories, type RepositoryHit } from '../../core/repo-search';
import { getSsoOrganizations } from '../../core/sso';
import { esc, renderMarked } from '../../utils/helpers';
import { ICON_CLOSE, ICON_ORGANIZATION, ICON_PERSON, ICON_PIN, ICON_REPO, ICON_SEARCH } from '../icons';
import { renderEmptyState } from './empty-state';
import { togglePin } from './pin';
import { renderSsoNotice } from './sso-notice';

function highlight(text: string, keyword: string): string {
  const start = text.toLowerCase().indexOf(keyword);
  if (start < 0) return esc(text);
  const end = start + keyword.length;
  return esc(text.slice(0, start)) + `<mark>${esc(text.slice(start, end))}</mark>` + esc(text.slice(end));
}

function hitHtml(name: string, index: number, keyword: string, showOwner: boolean, hit?: RepositoryHit): string {
  const [owner, repo] = name.split('/');
  const prefix = showOwner ? `<span class="aad-hit-owner">${highlight(owner, keyword)}/</span>` : '';
  const marked = hit?.nameMarked.startsWith(owner + '/') && hit.nameMarked.includes('<em>')
    ? renderMarked(hit.nameMarked.slice(owner.length + 1)) : highlight(repo ?? name, keyword);
  const detail = hit ? [hit.archived && 'Archived', !hit.isPublic && 'Private', esc(hit.language),
    hit.descriptionMarked && renderMarked(hit.descriptionMarked)].filter(Boolean).join(' · ') : '';
  const action = hit ? 'Pin' : 'Unpin';
  return `<div class="aad-hit" id="aad-hit-${index}" role="option" aria-selected="false" data-index="${index}">
    <a class="aad-hit-main" href="https://github.com/${esc(name)}" target="_blank" rel="noopener" title="${esc(name)}" aria-label="${esc(name)}">
      ${ICON_REPO}<span class="aad-hit-text">
        <span class="aad-hit-name">${prefix}${marked}</span>
        ${detail ? `<span class="aad-hit-desc">${detail}</span>` : ''}
      </span>
    </a>
    <button type="button" class="aad-icon-btn aad-pin${hit ? '' : ' is-on'}" data-pin="${esc(name)}"
      aria-pressed="${!hit}" title="${action} ${esc(name)}" aria-label="${action} ${esc(name)}">${ICON_PIN}</button>
  </div>`;
}

export function createSearchBox(
  getOrganizationSetting: () => string, tag: () => string | null, signal: AbortSignal,
) {
  const el = document.createElement('div');
  el.className = 'aad-search';
  el.innerHTML = `<span class="aad-search-icon" aria-hidden="true">${ICON_SEARCH}</span>
    <input class="aad-input aad-search-input" type="search" role="combobox" aria-expanded="false"
      aria-autocomplete="list" aria-controls="aad-search-results" aria-label="Find or pin a repository" title="Find or pin a repository (Alt+K)"
      aria-keyshortcuts="Alt+K" placeholder="Find or pin a repository…" autocomplete="off" spellcheck="false">
    <button type="button" class="aad-icon-btn aad-search-clear" aria-label="Clear search" hidden>${ICON_CLOSE}</button>
    <div class="aad-search-menu" hidden>
      <div id="aad-search-results" role="listbox" aria-label="Repositories"></div>
      <div class="aad-search-status" role="status"></div>
    </div>`;
  const input = el.querySelector('input')!;
  const clear = el.querySelector<HTMLButtonElement>('.aad-search-clear')!;
  const menu = el.querySelector<HTMLElement>('.aad-search-menu')!;
  const results = el.querySelector<HTMLElement>('#aad-search-results')!;
  const status = el.querySelector<HTMLElement>('.aad-search-status')!;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request: AbortController | undefined;
  const remote = new Map<string, RepositoryHit>();
  const names: string[] = [];
  let message = '';
  let notice = '';
  let active = 0;

  // The card clips its children. Anchor the dropdown to the input inside the visible viewport.
  function place(): void {
    if (menu.hidden) return;
    const rect = input.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const bottom = top + (viewport?.height ?? window.innerHeight);
    if (!rect.width || rect.bottom <= top || rect.top >= bottom) { close(); return; }
    const below = bottom - rect.bottom - 14;
    const above = rect.top - top - 14;
    const flip = below < 180 && above > below;
    menu.style.left = rect.left + 'px';
    menu.style.width = rect.width + 'px';
    menu.style.top = (flip ? rect.top - 6 : rect.bottom + 6) + 'px';
    menu.style.transform = flip ? 'translateY(-100%)' : '';
    menu.style.maxHeight = Math.min(440, flip ? above : below) + 'px';
  }

  function select(index: number): void {
    const previous = results.querySelector('.is-active');
    previous?.classList.remove('is-active');
    previous?.setAttribute('aria-selected', 'false');
    active = index;
    const option = results.querySelector<HTMLElement>(`#aad-hit-${active}`);
    if (!option) { input.removeAttribute('aria-activedescendant'); return; }
    option.classList.add('is-active');
    option.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', option.id);
  }

  function render(): void {
    const query = input.value.trim();
    menu.hidden = !query;
    clear.hidden = !input.value;
    input.setAttribute('aria-expanded', String(!!query));
    el.classList.toggle('is-loading', !!request);
    const selected = names[active];
    names.length = 0;
    if (!query) {
      results.replaceChildren();
      status.replaceChildren();
      input.removeAttribute('aria-activedescendant');
      return;
    }
    const candidate = parseRepository(query);
    const keyword = (candidate || query).toLowerCase();
    const current = tag();
    const pins = new Map(getFavorites().map(name => [name.toLowerCase(), name]));
    const local = [...pins].filter(([id, name]) =>
      (id.includes(keyword) || remote.has(id)) && (!current || hasTag(name, current) || (candidate && id === keyword))
    ).map(([, name]) => name);
    const others = [...remote].filter(([id]) => !pins.has(id)).map(([, hit]) => hit.fullName);
    const login = getCurrentLogin().toLowerCase();

    function section(title: string, items: string[], kind: 'Pinned' | 'Organization' | 'Personal'): string {
      if (!items.length) return '';
      const pinned = kind === 'Pinned';
      const icon = pinned ? ICON_PIN : kind === 'Organization' ? ICON_ORGANIZATION : ICON_PERSON;
      const owners = pinned ? groupByOwner(items) : [];
      const subtitle = pinned ? (owners.length === 1 ? owners[0].owner : '') : kind;
      const rows = items.map(name => {
        const hit = pinned ? undefined : remote.get(name.toLowerCase());
        return hitHtml(name, names.push(name) - 1, keyword, owners.length > 1, hit);
      }).join('');
      return `<div role="group" class="aad-search-group" aria-label="${esc(title)}">
        <div class="aad-search-heading" aria-hidden="true">${icon}<strong>${esc(title)}</strong>
          <span class="aad-tab-count">${items.length}</span><span class="aad-search-kind">${esc(subtitle)}</span>
        </div>${rows}</div>`;
    }

    results.innerHTML = section('Pinned repositories', local, 'Pinned') +
      groupByOwner(others).map(({ owner, names }) =>
        section(owner, names, owner.toLowerCase() === login ? 'Personal' : 'Organization')).join('');
    const add = candidate && !pins.has(keyword);
    const hint = add ? `Press Enter to pin ${candidate}${current ? ` with tag “${current}”` : ''}.` : '';
    if (request) status.innerHTML = '<div class="aad-search-loading">Searching GitHub…</div>';
    else if (hint) status.innerHTML = `<div class="aad-hint">${esc(hint)}</div>`;
    else if (message) status.innerHTML = renderEmptyState({ icon: 'search', title: 'Search incomplete', message, danger: true });
    else if (!names.length && !notice) status.innerHTML = renderEmptyState({
      icon: 'search', title: 'No repositories found', message: 'Try another name or enter owner/repo to pin it.',
    });
    else status.replaceChildren();
    if (notice) status.insertAdjacentHTML('beforeend', notice);
    select(Math.max(0, names.indexOf(selected)));
    place();
  }

  async function run(query: string, searchSignal: AbortSignal): Promise<void> {
    const login = getCurrentLogin();
    // Separate result pages prevent a busy organization from crowding out personal repositories.
    const organizations = getOrganizations(getOrganizationSetting()).then(orgs => {
      if (!orgs.length && !login) throw new Error('No organization found. Set one in the settings.');
      return searchRepositories(orgs, query, '', searchSignal);
    });
    const responses = await Promise.allSettled([searchRepositories([], query, login, searchSignal), organizations]);
    if (searchSignal.aborted) return;
    request = undefined;
    for (const response of responses) {
      if (response.status === 'rejected') {
        const error = response.reason;
        message = error instanceof LoginRequiredError ? 'Sign in to GitHub to search'
          : error instanceof Error ? error.message : 'GitHub search failed.';
        continue;
      }
      for (const hit of response.value.hits) remote.set(hit.fullName.toLowerCase(), hit);
      const blocked = response.value.ssoBlocked;
      if (blocked.length) notice = renderSsoNotice(getSsoOrganizations().filter(o =>
        blocked.some(l => l.toLowerCase() === o.login.toLowerCase())), true);
    }
    render();
  }

  function cancel(): void {
    clearTimeout(timer);
    request?.abort();
    request = undefined;
  }

  function reset(): void {
    cancel();
    menu.scrollTop = 0;
    const query = input.value.trim();
    remote.clear();
    names.length = 0;
    active = 0;
    notice = message = '';
    // Never send a pasted URL (possibly containing private query parameters) to search.
    if (query && !parseRepository(query) && !/^https?:/i.test(query)) {
      request = new AbortController();
      const { signal } = request;
      timer = setTimeout(() => void run(query, signal), 250);
    }
    render();
  }

  function close(): void {
    if (menu.hidden && !input.value) return;
    input.value = '';
    reset();
  }

  clear.addEventListener('click', () => { close(); input.focus(); });
  input.addEventListener('input', reset);
  el.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (input.value) { close(); input.focus(); } else input.blur();
      return;
    }
    if (event.target !== input) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!names.length) return;
      event.preventDefault();
      select((active + (event.key === 'ArrowDown' ? 1 : -1) + names.length) % names.length);
      results.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (event.repeat) return;
      const candidate = parseRepository(input.value);
      if (candidate && !isFavorite(candidate)) {
        void togglePin(candidate, tag());
        close();
      } else if (candidate || names[active]) {
        window.open('https://github.com/' + (candidate || names[active]), '_blank', 'noopener');
        close();
      }
    }
  });
  results.addEventListener('pointermove', event => {
    const row = (event.target as Element).closest<HTMLElement>('.aad-hit');
    if (row && Number(row.dataset.index) !== active) select(Number(row.dataset.index));
  });
  menu.addEventListener('auxclick', event => {
    if (event.button === 1 && (event.target as Element).closest('a')) close();
  });
  menu.addEventListener('click', event => {
    const target = event.target as Element;
    const pin = target.closest<HTMLElement>('[data-pin]')?.dataset.pin;
    if (pin) {
      input.focus({ preventScroll: true });
      void togglePin(pin, tag());
    } else if (target.closest('a')) close();
  });
  const dismiss = (event: Event): void => { if (!el.contains(event.target as Node)) close(); };
  document.addEventListener('pointerdown', dismiss, { capture: true, signal });
  document.addEventListener('focusin', dismiss, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); }, { signal });
  const observer = new ResizeObserver(place);
  observer.observe(input);
  window.addEventListener('scroll', place, { signal });
  window.addEventListener('resize', place, { signal });
  window.visualViewport?.addEventListener('resize', place, { signal });
  signal.addEventListener('abort', () => { cancel(); observer.disconnect(); });
  return { el, input, render, reset };
}
