/**
 * Work dashboard that replaces GitHub's home page: repository search on top, then a sidebar with
 * the favorite repositories (navigation, always visible) next to a workspace whose tabs hold the
 * work queues (my open pull requests, review requests, …). A new queue is one entry in `panels`. GitHub's own home content is
 * only hidden (a class on <html>), so turning the dashboard off restores the original page.
 */
import { getSsoOrganizations, subscribeSso } from '../../core/sso';
import { esc } from '../../utils/helpers';
import { ICON_EYE, ICON_PULL } from '../icons';
import { createFavoritesCard } from './favorites-card';
import { createPullRequestCard, type CardController } from './pr-card';
import { createSearchBox, type SearchBox } from './search-box';
import { renderSsoNotice } from './sso-notice';

const ROOT_ID = 'aad-dashboard';
const HOME_CLASS = 'aad-home';
const STALE_AFTER_MS = 3 * 60 * 1000;
const TAB_KEY = 'dashboard_tab';

interface Panel {
  id: string;
  title: string;
  icon: string;
  /** Highlight the badge while there is something to act on (e.g. review requests). */
  attention: boolean;
  count: number | null;
  controller: CardController;
}

interface Dashboard {
  root: HTMLElement;
  cards: CardController[];
  search: SearchBox;
  loadedAt: number;
}

let dashboard: Dashboard | null = null;
let observer: MutationObserver | null = null;
let organizationSetting = '';

function build(): Dashboard {
  const root = document.createElement('div');
  root.id = ROOT_ID;
  root.innerHTML = `<h1 class="aad-sr-only">Work dashboard</h1>
    <div class="aad-dash-top" data-search></div>
    <div data-sso></div>
    <div class="aad-workspace" data-workspace></div>`;

  const search = createSearchBox(() => organizationSetting);
  root.querySelector('[data-search]')!.append(search.el);

  const favorites = createFavoritesCard();

  const work = document.createElement('section'); // declared first: panels report their counts while being created
  work.className = 'aad-card aad-work';

  // Work queues: each becomes a tab (icon, title, count badge) and a panel. Add new ones here.
  const panels: Panel[] = [];
  const addPanel = (id: string, title: string, icon: string, make: (onCount: (n: number | null) => void) => CardController, attention = false): void => {
    const panel: Panel = { id, title, icon, attention, count: null, controller: null as unknown as CardController };
    panel.controller = make((n) => { panel.count = n; paintBadge(panel); });
    panels.push(panel);
  };
  addPanel('mine', 'My pull requests', ICON_PULL, (onCount) => createPullRequestCard({
    title: 'My open pull requests',
    kind: 'authored',
    showStatus: true,
    onCount,
    empty: { icon: 'check', title: 'All clear', message: 'You have no open pull requests.' },
  }));
  addPanel('review', 'Review requested', ICON_EYE, (onCount) => createPullRequestCard({
    title: 'Review requested',
    kind: 'review',
    showStatus: false,
    onCount,
    empty: { icon: 'inbox', title: 'Nothing to review', message: 'Nobody asked you personally, and you have no review in progress.' },
  }), true);

  work.innerHTML = `<div class="aad-work-tabs" role="tablist" aria-label="Work queues">${panels.map((p) =>
    `<button type="button" role="tab" class="aad-work-tab" id="aad-wt-${p.id}" data-tab="${p.id}" aria-controls="aad-wp-${p.id}"><span class="aad-title-icon">${p.icon}</span>${esc(p.title)}<span class="aad-badge" data-badge hidden></span></button>`).join('')}</div>
    <div class="aad-work-panels"></div>`;
  panels.forEach((p) => {
    p.controller.el.id = `aad-wp-${p.id}`;
    p.controller.el.setAttribute('role', 'tabpanel');
    p.controller.el.setAttribute('aria-labelledby', `aad-wt-${p.id}`);
    work.querySelector('.aad-work-panels')!.append(p.controller.el);
  });

  function paintBadge(panel: Panel): void {
    const badge = work.querySelector<HTMLElement>(`[data-tab="${panel.id}"] [data-badge]`);
    if (!badge) return;
    badge.hidden = panel.count === null;
    badge.textContent = String(panel.count ?? '');
    badge.classList.toggle('is-attention', panel.attention && (panel.count ?? 0) > 0);
  }

  function select(id: string, focus = false): void {
    const active = panels.find((p) => p.id === id) ?? panels[0];
    panels.forEach((p) => {
      const on = p === active;
      p.controller.el.hidden = !on;
      const tab = work.querySelector<HTMLElement>(`[data-tab="${p.id}"]`)!;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
    });
    try { GM_setValue(TAB_KEY, active.id); } catch { /* the choice is only a convenience */ }
  }
  work.addEventListener('click', (event) => {
    const tab = (event.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    if (tab) select(tab.dataset.tab!);
  });
  work.addEventListener('keydown', (event) => {
    const tab = (event.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    if (!tab) return;
    const index = panels.findIndex((p) => p.id === tab.dataset.tab);
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? panels.length - 1
      : event.key === 'ArrowRight' ? (index + 1) % panels.length : event.key === 'ArrowLeft' ? (index - 1 + panels.length) % panels.length : -1;
    if (target < 0) return;
    event.preventDefault();
    select(panels[target].id, true);
  });
  panels.forEach(paintBadge);
  select(GM_getValue<string>(TAB_KEY, panels[0].id));

  root.querySelector('[data-workspace]')!.append(favorites.el, work);

  const sso = root.querySelector<HTMLElement>('[data-sso]')!;
  const paintSso = () => { sso.innerHTML = renderSsoNotice(getSsoOrganizations()); };
  subscribeSso(paintSso);
  paintSso();

  return { root, cards: [favorites, ...panels.map((p) => p.controller)], search, loadedAt: 0 };
}

function refreshAll(force = false): void {
  if (!dashboard) return;
  dashboard.loadedAt = Date.now();
  dashboard.cards.forEach((card) => void card.refresh(force));
}

/** (Re)attach the dashboard to GitHub's main container if a navigation removed it. */
function ensureMounted(): void {
  const main = document.querySelector<HTMLElement>('.application-main');
  if (!main || !dashboard || dashboard.root.parentElement === main) return;
  main.prepend(dashboard.root);
}

function onVisibility(): void {
  if (document.visibilityState === 'visible' && dashboard && Date.now() - dashboard.loadedAt > STALE_AFTER_MS) refreshAll();
}

function unmount(): void {
  document.documentElement.classList.remove(HOME_CLASS);
  observer?.disconnect();
  observer = null;
  document.removeEventListener('visibilitychange', onVisibility);
  dashboard?.root.remove();
  dashboard = null;
}

/** Show the dashboard on the GitHub home page; remove it (and restore GitHub's page) elsewhere. */
export function mountDashboard(enabled: boolean, organizations: string): void {
  if (!enabled) {
    if (dashboard) unmount();
    return;
  }
  organizationSetting = organizations;
  document.documentElement.classList.add(HOME_CLASS);
  if (!dashboard) {
    dashboard = build();
    observer = new MutationObserver(() => { if (!dashboard?.root.isConnected) ensureMounted(); });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('visibilitychange', onVisibility);
    ensureMounted();
    refreshAll();
  } else {
    ensureMounted();
  }
}

/** The organization setting changed: re-detect organizations for the next search. */
export function updateDashboardOrganizations(organizations: string): void {
  organizationSetting = organizations;
  dashboard?.search.reset();
}
