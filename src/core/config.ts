/**
 * Persistent config via GM_getValue / GM_setValue
 */
import { themeChoices, type Theme } from '../themes';

type Snow = NonNullable<Theme['snow']>;
export type Snowfall = 'off' | keyof Snow['count'];
export type Wind = keyof Snow['windPxPerSecond'];

export interface Config {
  theme: string;
  themeMotion: boolean;
  snowfall: Snowfall;
  wind: Wind;
  windDirection: 'left' | 'right';
  snowArea: 'full' | 'edges';
  /** Fallback poll interval (seconds) while monitoring a run. */
  interval: number;
  /** Show the log-file hint in the run panel (logs are always persisted). */
  saveLog: boolean;
  panelVisible: boolean;
  /** Replace the GitHub home page with the work dashboard (pinned repositories, work panels, repository search). */
  homeDashboard: boolean;
  /** Comma-separated organization logins for repository search; empty = detect automatically. */
  organizations: string;
  /** Dashboard panels switched on or off by id; a panel that is absent is on. */
  panels: Record<string, boolean>;
}

export const INTERVAL_MIN = 5;
export const INTERVAL_MAX = 300;
export const INTERVAL_DEFAULT = 15;

const STORAGE_KEYS: Record<keyof Config, string> = {
  theme: 'appearance_theme',
  themeMotion: 'appearance_motion',
  snowfall: 'appearance_snowfall',
  wind: 'appearance_wind',
  windDirection: 'appearance_wind_direction',
  snowArea: 'appearance_snow_area',
  interval: 'interval',
  saveLog: 'save_log',
  panelVisible: 'panel_visible',
  homeDashboard: 'home_dashboard',
  organizations: 'organizations',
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

export function loadConfig(): Config {
  const theme = GM_getValue<unknown>(STORAGE_KEYS.theme, 'december');
  const snowfall = GM_getValue<unknown>(STORAGE_KEYS.snowfall, 'light');
  const wind = GM_getValue<unknown>(STORAGE_KEYS.wind, 'gusty');
  return {
    windDirection: GM_getValue<unknown>(STORAGE_KEYS.windDirection, 'right') === 'left' ? 'left' : 'right',
    wind: wind === 'off' || wind === 'gentle' || wind === 'strong' ? wind : 'gusty',
    snowArea: GM_getValue<unknown>(STORAGE_KEYS.snowArea, 'full') === 'edges' ? 'edges' : 'full',
    snowfall: snowfall === 'off' || snowfall === 'medium' || snowfall === 'heavy' ? snowfall : 'light',
    theme: typeof theme === 'string' && (theme === 'github' || themeChoices.has(theme)) ? theme : 'december',
    themeMotion: GM_getValue(STORAGE_KEYS.themeMotion, true),
    interval: normalizeInterval(GM_getValue(STORAGE_KEYS.interval, INTERVAL_DEFAULT)),
    saveLog: GM_getValue(STORAGE_KEYS.saveLog, false),
    panelVisible: GM_getValue(STORAGE_KEYS.panelVisible, true),
    homeDashboard: GM_getValue(STORAGE_KEYS.homeDashboard, true),
    organizations: String(GM_getValue(STORAGE_KEYS.organizations, '')),
    panels: normalizePanels(GM_getValue(STORAGE_KEYS.panels, {})),
  };
}

export function saveConfigField<K extends keyof Config>(key: K, value: Config[K]): void {
  GM_setValue(STORAGE_KEYS[key], value);
}
