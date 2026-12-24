/**
 * Work dashboard that replaces GitHub's home page: a sidebar with search and
 * the pinned repositories (navigation) next to a workspace whose tabs hold the
 * work queues (my open pull requests, review requests, issues, contributions). A new queue is one
 * entry in `PANEL_DEFINITIONS` plus one in `makers` below. Panels can be switched off in the settings,
 * and a panel requests its data only when it is first shown. GitHub's own home content is only
 * hidden (a class on <html>), so turning the dashboard off restores the original page.
 */
import { isPanelEnabled, type Config } from '../../core/config';
import { PANEL_DEFINITIONS } from '../../core/dashboard-layout';
import { getSsoOrganizations, subscribeSso } from '../../core/sso';
import { esc } from '../../utils/helpers';
import { ICON_CALENDAR, ICON_EYE, ICON_ISSUE, ICON_PULL, ICON_STAR } from '../icons';
import { createContributionsPanel } from './contributions-panel';
import { createFavoritesCard } from './favorites-card';
import { createIssuePanel } from './issue-panel';
import { createPullRequestCard, type CardController } from './pr-card';
import { createStarredPanel } from './starred-panel';
import { installSidebar } from './sidebar';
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
  enabled: boolean;
  /** Set when the panel was first shown: only then is its data requested. */
  loaded: boolean;
  controller: CardController;
}

interface Dashboard {
  root: HTMLElement;
  favorites: ReturnType<typeof createFavoritesCard>;
  destroy(): void;
  setLayout(): void;
  loadedAt: number;
  /** Refresh the favorites and every panel that has been opened (closed ones stay untouched). */
  refresh(): void;
  setPanels(settings: Record<string, boolean>): void;
}

let dashboard: Dashboard | null = null;
let observer: MutationObserver | null = null;

function build(config: Config): Dashboard {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const root = document.createElement('div');
  root.id = ROOT_ID;
  root.innerHTML = `<h1 class="aad-sr-only">Work dashboard</h1>
    <div data-sso></div>
    <div class="aad-workspace" data-workspace></div>`;

  const favorites = createFavoritesCard(() => config.organizations, signal);
  const work = document.createElement('section'); // declared first: panels report their counts while being created
  work.className = 'aad-card aad-work';

  // Work queues: each becomes a tab (icon, title, count badge) and a panel.
  type Maker = { icon: string; attention?: boolean; make: (onCount: (n: number | null) => void) => CardController };
  const makers: Record<string, Maker> = {
    mine: {
      icon: ICON_PULL,
      make: (onCount) => createPullRequestCard({
        title: 'My open pull requests', kind: 'authored', showStatus: true, onCount,
        empty: { icon: 'check', title: 'All clear', message: 'You have no open pull requests.' },
      }),
    },
    review: {
      icon: ICON_EYE,
      attention: true,
      make: (onCount) => createPullRequestCard({
        title: 'Review requested', kind: 'review', showStatus: false, onCount,
        empty: { icon: 'inbox', title: 'Nothing to review', message: 'Nobody asked you personally, and you have no review in progress.' },
      }),
    },
    issues: { icon: ICON_ISSUE, make: (onCount) => createIssuePanel({ onCount }) },
    starred: { icon: ICON_STAR, make: () => createStarredPanel({ signal }) },
    contributions: { icon: ICON_CALENDAR, make: () => createContributionsPanel() },
  };
  const panels: Panel[] = PANEL_DEFINITIONS.map((def) => {
    const maker = makers[def.id];
    const panel: Panel = { id: def.id, title: def.title, icon: maker.icon, attention: !!maker.attention, count: null, enabled: true, loaded: false, controller: null as unknown as CardController };
    panel.controller = maker.make((n) => { panel.count = n; paintBadge(panel); });
    return panel;
  });

  work.innerHTML = `<div class="aad-work-tabs" role="tablist" aria-label="Work queues">${panels.map((p) =>
    `<button type="button" role="tab" class="aad-work-tab" id="aad-wt-${p.id}" data-tab="${p.id}" aria-controls="aad-wp-${p.id}"><span class="aad-title-icon">${p.icon}</span>${esc(p.title)}<span class="aad-badge" data-badge hidden></span></button>`).join('')}</div>
    <div class="aad-work-panels"></div>`;
  panels.forEach((p) => {
    p.controller.el.id = `aad-wp-${p.id}`;
    p.controller.el.setAttribute('role', 'tabpanel');
    p.controller.el.setAttribute('aria-labelledby', `aad-wt-${p.id}`);
    p.controller.el.hidden = true;
    work.querySelector('.aad-work-panels')!.append(p.controller.el);
  });

  const enabledPanels = (): Panel[] => panels.filter((p) => p.enabled);
  const tabOf = (p: Panel): HTMLElement => work.querySelector<HTMLElement>(`[data-tab="${p.id}"]`)!;

  function paintBadge(panel: Panel): void {
    const badge = work.querySelector<HTMLElement>(`[data-tab="${panel.id}"] [data-badge]`);
    if (!badge) return;
    badge.hidden = panel.count === null;
    badge.textContent = String(panel.count ?? '');
    badge.classList.toggle('is-attention', panel.attention && (panel.count ?? 0) > 0);
  }

  /** Request a panel's data the first time it is shown, never before. */
  function load(panel: Panel, force = false): void {
    if (panel.loaded && !force) return;
    panel.loaded = true;
    void panel.controller.refresh(force);
  }

  function select(id: string, focus = false): void {
    const list = enabledPanels();
    const active = list.find((p) => p.id === id) ?? list[0];
    panels.forEach((p) => {
      const on = p === active;
      p.controller.el.hidden = !on;
      const tab = tabOf(p);
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
    });
    if (!active) return;
    load(active);
    try { GM_setValue(TAB_KEY, active.id); } catch { /* the choice is only a convenience */ }
  }
  work.addEventListener('click', (event) => {
    const tab = (event.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    if (tab) select(tab.dataset.tab!);
  });
  work.addEventListener('keydown', (event) => {
    const tab = (event.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    const list = enabledPanels();
    if (!tab || list.length === 0) return;
    const index = list.findIndex((p) => p.id === tab.dataset.tab);
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1
      : event.key === 'ArrowRight' ? (index + 1) % list.length : event.key === 'ArrowLeft' ? (index - 1 + list.length) % list.length : -1;
    if (target < 0) return;
    event.preventDefault();
    select(list[target].id, true);
  });

  const workspace = root.querySelector<HTMLElement>('[data-workspace]')!;
  workspace.append(favorites.el, work);

  /** Show only the enabled panels; with none left the favorites take the whole width. */
  function setPanels(settings: Record<string, boolean>): void {
    panels.forEach((p) => { p.enabled = isPanelEnabled(settings, p.id); tabOf(p).hidden = !p.enabled; });
    const any = enabledPanels().length > 0;
    work.hidden = !any;
    workspace.classList.toggle('is-solo', !any);
    const current = panels.find((p) => !p.controller.el.hidden && p.enabled);
    const preferred = config.layout.defaultPanel;
    select(current?.id ?? (preferred === 'last' ? GM_getValue<string>(TAB_KEY, '') : preferred));
  }
  const applySidebar = installSidebar(workspace, config, favorites.search.input, signal);
  function setLayout(): void {
    const { order, density, recent, filters } = config.layout;
    applySidebar();
    root.dataset.density = density;
    favorites.setRecent(recent);
    if (!filters && !root.classList.contains('hide-filters')) panels.forEach(p => p.controller.resetFilters?.());
    root.classList.toggle('hide-filters', !filters);
    panels.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    const tabs = work.querySelector('.aad-work-tabs')!;
    panels.forEach((p, index) => {
      const tab = tabOf(p);
      if (tab !== tabs.children[index]) tabs.insertBefore(tab, tabs.children[index]);
    });
  }
  setLayout();
  panels.forEach(paintBadge);
  setPanels(config.panels);

  const sso = root.querySelector<HTMLElement>('[data-sso]')!;
  const paintSso = () => { sso.innerHTML = renderSsoNotice(getSsoOrganizations()); };
  signal.addEventListener('abort', subscribeSso(paintSso));
  paintSso();

  const refresh = (): void => {
    favorites.refresh();
    panels.filter((p) => p.enabled && p.loaded).forEach((p) => load(p, true));
  };
  return { root, favorites, loadedAt: Date.now(), refresh, setPanels, setLayout, destroy: () => lifecycle.abort() };
}

function refreshAll(): void {
  if (!dashboard) return;
  dashboard.loadedAt = Date.now();
  dashboard.refresh();
}

/** (Re)attach the dashboard to GitHub's main container if a navigation removed it. */
function ensureMounted(): void {
  const main = document.querySelector<HTMLElement>('.application-main');
  if (!main || !dashboard || dashboard.root.parentElement === main) return;
  main.prepend(dashboard.root);
}

function onVisibility(): void {
  if (document.visibilityState !== 'visible' || !dashboard) return;
  if (Date.now() - dashboard.loadedAt > STALE_AFTER_MS) refreshAll();
  else dashboard.favorites.refresh();
}

function unmount(): void {
  document.documentElement.classList.remove(HOME_CLASS);
  observer?.disconnect();
  observer = null;
  document.removeEventListener('visibilitychange', onVisibility);
  dashboard?.destroy();
  dashboard?.root.remove();
  dashboard = null;
}

/** Show the dashboard on the GitHub home page; remove it (and restore GitHub's page) elsewhere. */
export function mountDashboard(enabled: boolean, config: Config): void {
  if (!enabled) {
    if (dashboard) unmount();
    return;
  }
  document.documentElement.classList.add(HOME_CLASS);
  if (!dashboard) {
    dashboard = build(config);
    observer = new MutationObserver(() => { if (!dashboard?.root.isConnected) ensureMounted(); });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('visibilitychange', onVisibility);
    ensureMounted(); // the build already requested the data of the panel that is showing
  } else {
    ensureMounted();
  }
}

/** The organization setting changed: re-detect organizations for the next search. */
export function updateDashboardOrganizations(): void {
  dashboard?.favorites.search.reset();
}

/** The panel switches in the settings changed: show or hide tabs without rebuilding anything. */
export function updateDashboardPanels(panels: Record<string, boolean>): void {
  dashboard?.setPanels(panels);
}

export function updateDashboardLayout(): void {
  dashboard?.setLayout();
}
