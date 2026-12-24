import { saveConfigField, saveThemeSettings, type Config, type ThemeSettings } from '../core/config';
import { activeTheme, themeAsset, themes } from '../themes';
import { esc } from '../utils/helpers';
import { CHECK_ICONS, ICON_SETTINGS } from './icons';
import { choiceMenu, toggleRow } from './settings-controls';

const githubPreview = `<svg viewBox="0 0 180 92" fill="none" aria-hidden="true">
  <rect x="16" y="11" width="148" height="82" rx="6" fill="var(--aad-bg)" stroke="currentColor" stroke-opacity=".25"/>
  <path d="M16 29H164" stroke="currentColor" opacity=".2"/>
  <circle cx="26" cy="20" r="3.5" fill="currentColor"/>
  <path d="M36 20h20m6 0h12m6 0h17m44 0h12" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".35"/>
  <path d="M26 41h38" stroke="#4493f8" stroke-width="4" stroke-linecap="round"/>
  <rect x="130" y="37" width="25" height="9" rx="2" fill="#238636"/>
  <rect x="25" y="52" width="130" height="50" rx="3" stroke="currentColor" stroke-opacity=".2"/>
  <path d="M32 60h4m-4 12h4m-4 12h4" stroke="#4493f8" stroke-width="4"/>
  <path d="M42 60h22m-22 12h16m-16 12h26m15-24h32M83 72h42M83 84h27m28-24h10m-10 12h10m-10 12h10" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".26"/>
</svg>`;

function card(id: string): string {
  const theme = themes.get(id);
  const name = esc(theme?.name ?? 'GitHub default');
  // Isolate the preview's SVG definitions from the full-size dashboard scene.
  const image = theme?.scene
    ? themeAsset(id, theme.scene).replace(/(id="|#)aad-/g, '$1aad-preview-')
    : githubPreview;
  return `<div class="aad-theme-card">
    <button type="button" data-theme-id="${id}" aria-label="Use ${name}">
      <span class="aad-theme-preview" data-preview="${id}" aria-hidden="true">${image}</span>
      <span class="aad-theme-check">${CHECK_ICONS.success}</span>
      <span class="aad-theme-name">${name}</span>
      <span class="aad-theme-date">${theme ? esc(theme.schedule?.name ?? 'Manual only') : 'Outside holidays'}</span>
    </button>
    ${theme ? `<button type="button" class="aad-icon-btn" data-edit="${id}" aria-controls="aad-st-theme-options"
      aria-label="Configure ${name}" title="Configure ${name}">${ICON_SETTINGS}</button>` : ''}
  </div>`;
}

export function initThemeSettings(host: HTMLElement, config: Config, onChange: (key: keyof Config) => void) {
  host.innerHTML = `
    ${toggleRow('aad-st-auto', 'Automatic holiday themes', 'Each theme runs from 7 days before its holiday through 7 days after.', config.theme === 'auto')}
    <div class="aad-theme-grid" role="group" aria-label="Themes">
      ${['github', ...themes.keys()].map(card).join('')}
    </div>
    <div id="aad-st-theme-options"></div>`;
  const automatic = host.querySelector<HTMLInputElement>('#aad-st-auto')!;
  const options = host.querySelector<HTMLElement>('#aad-st-theme-options')!;
  const cards = host.querySelectorAll<HTMLButtonElement>('[data-theme-id]');
  const editors = host.querySelectorAll<HTMLButtonElement>('[data-edit]');

  function edit(id: string) {
    editors.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.edit === id)));
    renderOptions(options, id, config, () => onChange('themeSettings'));
  }

  function sync() {
    const active = activeTheme(config.theme);
    automatic.checked = config.theme === 'auto';
    cards.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.themeId === active)));
    edit(active);
  }

  function choose(value: string) {
    config.theme = value;
    saveConfigField('theme', value);
    sync();
    onChange('theme');
  }

  automatic.onchange = () => choose(automatic.checked ? 'auto' : 'github');
  cards.forEach(button => button.onclick = () => choose(button.dataset.themeId!));
  editors.forEach(button => button.onclick = () => edit(button.dataset.edit!));
  host.addEventListener('aad:midnight', sync);
  sync();
}

function renderOptions(container: HTMLElement, id: string, config: Config, onChange: () => void) {
  const theme = themes.get(id);
  if (!theme) {
    container.innerHTML = '<p class="aad-st-hint">GitHub uses your account’s appearance settings. Your holiday preferences are saved.</p>';
    return;
  }

  const settings = config.themeSettings[id];
  const effects = Object.entries(theme.effects ?? {});
  const particles = theme.particles;
  const active = id === activeTheme(config.theme);
  container.innerHTML = `
    <h4>${esc(theme.name)} settings${active ? '' : '<small>Inactive theme</small>'}</h4>
    <div class="aad-theme-switches">
      ${toggleRow('aad-st-motion', 'Animations', 'Respects reduced motion on your device.', settings.motion)}
      ${effects.map(([key, effect], i) => toggleRow(`aad-st-effect-${i}`, esc(effect.name), esc(effect.description), !settings.hiddenEffects.includes(key))).join('')}
    </div>
    <div class="aad-theme-fields"></div>`;

  function save() {
    saveThemeSettings(id, settings);
    if (id === activeTheme(config.theme)) onChange();
    syncMenus();
  }

  const motion = container.querySelector<HTMLInputElement>('#aad-st-motion')!;
  motion.onchange = () => {
    settings.motion = motion.checked;
    save();
  };
  effects.forEach(([key], i) => {
    const input = container.querySelector<HTMLInputElement>(`#aad-st-effect-${i}`)!;
    input.onchange = () => {
      if (input.checked) settings.hiddenEffects = settings.hiddenEffects.filter(name => name !== key);
      else settings.hiddenEffects.push(key);
      save();
    };
  });

  const fields = container.querySelector<HTMLElement>('.aad-theme-fields')!;
  function field<K extends 'density' | 'size' | 'wind' | 'windDirection' | 'area'>(
    key: K, label: string, choices: Record<ThemeSettings[K], string>,
  ) {
    const wrapper = document.createElement('div');
    const id = `aad-st-${key}`;
    wrapper.innerHTML = `<label for="${id}">${esc(label)}</label><div class="aad-choice"></div>`;
    fields.append(wrapper);
    return choiceMenu(wrapper.querySelector('.aad-choice')!, id, label, choices, settings[key], value => {
      settings[key] = value;
      save();
    });
  }

  if (!particles) return;
  const density = field('density', particles.name, { off: 'Off', light: 'Light', medium: 'Medium', heavy: 'Heavy' });
  const size = particles.sizeControl && field('size', particles.sizeControl, { small: 'Small', medium: 'Medium', large: 'Large' });
  const area = particles.coverage && field('area', particles.coverage, { full: 'Full screen', edges: 'Edges only' });
  const wind = field('wind', 'Wind', { off: 'Off', gentle: 'Gentle', gusty: 'Gusty', strong: 'Strong' });
  const direction = field('windDirection', 'Wind direction', { right: 'To the right', left: 'To the left' });

  function syncMenus() {
    if (!particles) return;
    density.disabled = !settings.motion;
    wind.disabled = density.disabled || settings.density === 'off';
    if (size) size.disabled = wind.disabled;
    if (area) area.disabled = wind.disabled;
    direction.disabled = wind.disabled || settings.wind === 'off';
  }
  syncMenus();
}
