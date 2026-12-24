import type { Config } from '../core/config';
import { activeTheme, themeAsset, themes } from '../themes';
import { applyParticles } from './particles';

let midnight: ReturnType<typeof setTimeout> | undefined;

/** Reconcile theme changes, local calendar boundaries and GitHub's Turbo navigations. */
export function applyAppearance(config: Config | null): void {
  const now = new Date();
  const automatic = config?.theme === 'auto';
  if (automatic && !midnight) {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    midnight = setTimeout(() => {
      midnight = undefined;
      const previous = document.documentElement.dataset.aadTheme;
      applyAppearance(config);
      if (previous !== document.documentElement.dataset.aadTheme) {
        document.getElementById('aad-st-themes')?.dispatchEvent(new Event('aad:midnight'));
      }
    }, next.getTime() - now.getTime());
  } else if (!automatic && midnight) {
    clearTimeout(midnight);
    midnight = undefined;
  }

  const id = config ? activeTheme(config.theme, now) : 'github';
  const theme = themes.get(id);
  const root = document.documentElement;
  const scene = document.getElementById('aad-theme-scene');
  const dashboard = document.getElementById('aad-dashboard');
  if (!theme || !config) {
    delete root.dataset.aadTheme;
    delete root.dataset.aadMotion;
    scene?.remove();
    delete root.dataset.aadHiddenEffects;
    applyParticles(null);
    return;
  }

  const settings = config.themeSettings[id];
  const mode = settings.motion ? 'animated' : 'still';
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
  const hidden = settings.hiddenEffects.join(' ');
  if (root.dataset.aadHiddenEffects !== hidden) root.dataset.aadHiddenEffects = hidden;
  applyParticles(settings, theme.particles);
}
