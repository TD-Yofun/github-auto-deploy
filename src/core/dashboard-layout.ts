/** The work-queue panels of the dashboard: what the settings list and what the workspace builds. */
export interface PanelDefinition {
  id: string;
  title: string;
  /** Shown under the switch in the settings. */
  description: string;
}

export const PANEL_DEFINITIONS: PanelDefinition[] = [
  { id: 'mine', title: 'My PRs', description: 'Your open pull requests with merge, CI and review status.' },
  { id: 'review', title: 'Reviews', description: 'Pull requests waiting for your review.' },
  { id: 'issues', title: 'Issues', description: 'Open issues assigned to you or created by you.' },
  { id: 'starred', title: 'Starred', description: 'Repositories you starred on GitHub (the latest page of your stars). Pin any of them to your dashboard.' },
  { id: 'contributions', title: 'Contributions', description: 'Your contribution graph for the last year or a calendar year.' },
];

export interface DashboardLayout {
  density: 'compact' | 'default' | 'relaxed';
  sidebarWidth: number | null;
  collapsed: boolean;
  order: string[];
  defaultPanel: string;
  recent: boolean;
  filters: boolean;
}

export const MIN_SIDEBAR = 280;
export const MAX_SIDEBAR = 480;

export function normalizeLayout(value: Partial<DashboardLayout> | null): DashboardLayout {
  const ids = PANEL_DEFINITIONS.map(p => p.id);
  const order = Array.isArray(value?.order) ? value.order.filter(id => ids.includes(id)) : [];
  const width = value?.sidebarWidth;
  const preferred = value?.defaultPanel ?? 'last';
  return {
    density: value?.density === 'compact' || value?.density === 'relaxed' ? value.density : 'default',
    sidebarWidth: typeof width === 'number' && Number.isFinite(width)
      ? Math.min(MAX_SIDEBAR, Math.max(MIN_SIDEBAR, Math.round(width))) : null,
    collapsed: value?.collapsed === true,
    order: [...new Set([...order, ...ids])],
    defaultPanel: ids.includes(preferred) ? preferred : 'last',
    recent: value?.recent !== false,
    filters: value?.filters !== false,
  };
}
