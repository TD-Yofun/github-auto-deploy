/**
 * Persistent config via GM_getValue / GM_setValue
 */
import { normalizeLayout, type DashboardLayout } from './dashboard-layout';
import { themes, type Theme } from '../themes';

type Particles = NonNullable<Theme['particles']>;
export interface ThemeSettings {
  motion: boolean;
  density: 'off' | keyof Particles['count'];
  size: 'small' | 'medium' | 'large';
  wind: keyof Particles['windPxPerSecond'];
  windDirection: 'left' | 'right';
  area: 'full' | 'edges';
  hiddenEffects: string[];
}

export interface Config {
  theme: string;
  themeSettings: Record<string, ThemeSettings>;
  /** Fallback poll interval (seconds) while monitoring a run. */
  interval: number;
  /** Show the log-file hint in the run panel (logs are always persisted). */
  saveLog: boolean;
  panelVisible: boolean;
  /** Replace the GitHub home page with the work dashboard (pinned repositories, work panels, repository search). */
  homeDashboard: boolean;
  /** Comma-separated organization logins for repository search; empty = detect automatically. */
  organizations: string;
  layout: DashboardLayout;
  /** Dashboard panels switched on or off by id; a panel that is absent is on. */
  panels: Record<string, boolean>;
}

export const INTERVAL_MIN = 5;
export const INTERVAL_MAX = 300;
export const INTERVAL_DEFAULT = 15;

const STORAGE_KEYS: Record<Exclude<keyof Config, 'themeSettings'>, string> = {
  theme: 'appearance_theme',
  interval: 'interval',
  saveLog: 'save_log',
  panelVisible: 'panel_visible',
  homeDashboard: 'home_dashboard',
  organizations: 'organizations',
  layout: 'dashboard_layout',
  panels: 'dashboard_panels',
};

export const isPanelEnabled = (panels: Record<string, boolean>, id: string): boolean => panels[id] !== false;

export function normalizeInterval(value: unknown): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return INTERVAL_DEFAULT;
  return Math.min(INTERVAL_MAX, Math.max(INTERVAL_MIN, n));
}

function normalizePanels(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([id, on]) => [id, on !== false]));
}

// Only Christmas inherits the original global snow and animation preferences.
function loadThemeSettings(id: string, theme: Theme): ThemeSettings {
  const legacy = id === 'christmas';
  const saved = GM_getValue<Partial<ThemeSettings>>(`appearance_settings_${id}`, {});
  const old = (key: string) => legacy ? GM_getValue<unknown>(`appearance_${key}`) : undefined;
  const density = saved?.density ?? old('snowfall');
  const wind = saved?.wind ?? old('wind');
  return {
    motion: (saved?.motion ?? old('motion')) !== false,
    density: density === 'off' || density === 'medium' || density === 'heavy' ? density : 'light',
    wind: wind === 'off' || wind === 'gentle' || wind === 'strong' ? wind : 'gusty',
    windDirection: (saved?.windDirection ?? old('wind_direction')) === 'left' ? 'left' : 'right',
    area: theme.particles?.coverage && saved?.area === 'edges' ? 'edges' : 'full',
    size: theme.particles?.sizeControl && (saved?.size === 'small' || saved?.size === 'large') ? saved.size : 'medium',
    hiddenEffects: Object.keys(theme.effects ?? {}).filter(key =>
      Array.isArray(saved?.hiddenEffects) && saved.hiddenEffects.includes(key)),
  };
}

export function saveThemeSettings(id: string, settings: ThemeSettings): void {
  GM_setValue(`appearance_settings_${id}`, settings);
}

export function loadConfig(): Config {
  // The old December-only default now follows all holiday schedules.
  const value = GM_getValue<unknown>(STORAGE_KEYS.theme, 'auto');
  const theme = typeof value === 'string' && (value === 'github' || themes.has(value)) ? value : 'auto';
  return {
    theme,
    themeSettings: Object.fromEntries(Array.from(themes, ([id, theme]) => [id, loadThemeSettings(id, theme)])),
    interval: normalizeInterval(GM_getValue(STORAGE_KEYS.interval, INTERVAL_DEFAULT)),
    saveLog: GM_getValue(STORAGE_KEYS.saveLog, false),
    panelVisible: GM_getValue(STORAGE_KEYS.panelVisible, true),
    homeDashboard: GM_getValue(STORAGE_KEYS.homeDashboard, true),
    organizations: String(GM_getValue(STORAGE_KEYS.organizations, '')),
    layout: normalizeLayout(GM_getValue(STORAGE_KEYS.layout, {})),
    panels: normalizePanels(GM_getValue(STORAGE_KEYS.panels, {})),
  };
}

export function saveConfigField<K extends keyof typeof STORAGE_KEYS>(key: K, value: Config[K]): void {
  GM_setValue(STORAGE_KEYS[key], value);
}

/** A different tab may have disabled history since this page loaded. */
export function historyEnabled(): boolean {
  return GM_getValue(STORAGE_KEYS.homeDashboard, true) &&
    GM_getValue<Partial<DashboardLayout>>(STORAGE_KEYS.layout, {})?.recent !== false;
}
