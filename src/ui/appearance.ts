import type { Config, Snowfall } from '../core/config';
import valley from './christmas/valley.svg?raw';

let midnight: ReturnType<typeof setTimeout> | undefined;

// Randomize once per layer. CSS handles the falling motion, clipping and reduced motion.
function snowField(count: number): HTMLElement {
  const field = document.createElement('div');
  field.className = 'aad-snow-field';
  for (let i = 0; i < count; i++) {
    const flake = document.createElement('i');
    const depth = Math.random();
    const duration = 27 - depth * 14 + Math.random() * 4;
    flake.style.left = `${(i + Math.random()) / count * 100}%`;
    flake.style.width = `${2 + depth * 3}px`;
    flake.style.opacity = String(0.32 + depth * 0.4);
    flake.style.setProperty('--drift', `calc(${Math.random() * 2 - 1} * min(30cqw, 3vw))`);
    flake.style.animationDuration = `${duration}s`;
    flake.style.animationDelay = `-${Math.random() * duration}s`;
    field.append(flake);
  }
  return field;
}

function applySnow(scene: HTMLElement | null, strength: Snowfall): void {
  const current = document.getElementById('aad-snowfall');
  if (strength === 'off' || (!scene && !document.querySelector('#js-repo-pjax-container, #repo-content-pjax-container, run-summary'))) {
    current?.remove();
    return;
  }
  const host = scene ?? document.body;
  if (current?.parentElement === host && current.dataset.strength === strength) return;
  current?.remove();
  const snow = document.createElement('div');
  snow.id = 'aad-snowfall';
  snow.dataset.strength = strength;
  snow.setAttribute('aria-hidden', 'true');
  const count = { light: 1, medium: 2, heavy: 3 }[strength];
  if (scene) snow.append(snowField(count * 64));
  else snow.append(snowField(count * 8), snowField(count * 8));
  host.append(snow);
}

/** Only mount the large illustration on our dashboard. Native pages keep GitHub's content surfaces. */
export function applyAppearance(config: Config | null): void {
  const now = new Date();
  const automatic = config?.theme === 'december';
  if (automatic && !midnight) {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    midnight = setTimeout(() => {
      midnight = undefined;
      applyAppearance(config);
    }, next.getTime() - now.getTime());
  } else if (!automatic && midnight) {
    clearTimeout(midnight);
    midnight = undefined;
  }

  const root = document.documentElement;
  let scene = document.getElementById('aad-winter-scene');
  if (!config || config.theme === 'github' || (automatic && now.getMonth() !== 11)) {
    delete root.dataset.aadChristmas;
    scene?.remove();
    document.getElementById('aad-snowfall')?.remove();
    return;
  }

  const mode = config.themeMotion ? 'animated' : 'still';
  if (root.dataset.aadChristmas !== mode) root.dataset.aadChristmas = mode;
  const dashboard = document.getElementById('aad-dashboard');
  if (dashboard && !scene) {
    scene = document.createElement('div');
    scene.id = 'aad-winter-scene';
    scene.setAttribute('aria-hidden', 'true');
    scene.innerHTML = valley;
    dashboard.prepend(scene);
  }
  applySnow(scene, config.themeMotion ? config.snowfall : 'off');
}
