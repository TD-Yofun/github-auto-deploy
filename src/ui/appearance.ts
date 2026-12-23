import type { Config } from '../core/config';
import { themeAsset, themeChoices } from '../themes';
import { applySnow } from './snowfall';

let midnight: ReturnType<typeof setTimeout> | undefined;

/** Reconcile theme changes, local calendar boundaries and GitHub's Turbo navigations. */
export function applyAppearance(config: Config | null): void {
  const now = new Date();
  const choice = config && themeChoices.get(config.theme);
  if (choice?.month && !midnight) {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    midnight = setTimeout(() => {
      midnight = undefined;
      applyAppearance(config);
    }, next.getTime() - now.getTime());
  } else if (!choice?.month && midnight) {
    clearTimeout(midnight);
    midnight = undefined;
  }

  const active = choice && (!choice.month || now.getMonth() + 1 === choice.month) ? choice : null;
  const root = document.documentElement;
  const scene = document.getElementById('aad-theme-scene');
  const dashboard = document.getElementById('aad-dashboard');
  if (!active || !config) {
    delete root.dataset.aadTheme;
    delete root.dataset.aadMotion;
    scene?.remove();
    applySnow(null);
    return;
  }

  const { id, theme } = active;
  const mode = config.themeMotion ? 'animated' : 'still';
  if (root.dataset.aadTheme !== id) root.dataset.aadTheme = id;
  if (root.dataset.aadMotion !== mode) root.dataset.aadMotion = mode;
  if (scene?.dataset.theme !== id) {
    scene?.remove();
    if (dashboard && theme.scene) {
      const backdrop = document.createElement('div');
      backdrop.id = 'aad-theme-scene';
      backdrop.dataset.theme = id;
      backdrop.setAttribute('aria-hidden', 'true');
      backdrop.innerHTML = themeAsset(id, theme.scene);
      dashboard.prepend(backdrop);
    }
  }
  applySnow(config, theme.snow);
}
