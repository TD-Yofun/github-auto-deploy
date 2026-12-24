import { isPanelEnabled, saveConfigField, type Config } from '../../core/config';
import { MAX_SIDEBAR, MIN_SIDEBAR, normalizeLayout, PANEL_DEFINITIONS, type DashboardLayout } from '../../core/dashboard-layout';
import { ICON_GRIP } from '../icons';
import { choiceMenu, toggleRow } from '../settings-controls';

export function initLayoutSettings(host: HTMLElement, config: Config, onChange: (key: keyof Config) => void): void {
  const field = (key: string, label: string) =>
    `<div><label for="aad-st-${key}">${label}</label><div class="aad-choice" data-field="${key}"></div></div>`;
  host.innerHTML = `<h4 class="aad-st-subtitle">Layout</h4>
    <div class="aad-layout-fields">
      ${field('density', 'Density')}
      ${field('default', 'Default panel')}
      ${field('width', 'Sidebar width')}
      <div class="aad-st-control" data-custom hidden>
        <input id="aad-st-pixels" type="number" min="${MIN_SIDEBAR}" max="${MAX_SIDEBAR}" aria-label="Custom sidebar width"> px
      </div>
    </div>
    <p class="aad-st-hint">The default panel opens on your next visit. Drag the sidebar divider to resize, or double-click to reset.</p>
    ${toggleRow('aad-st-recent', 'Recently opened', 'Keep up to five unpinned repositories locally for this account. Turn off to stop recording and hide the list.', config.layout.recent)}
    ${toggleRow('aad-st-filters', 'Show status filters', 'Filter loaded pull requests, reviews, issues and stars.', config.layout.filters)}
    <h4 class="aad-st-subtitle">Panels</h4>
    <p class="aad-st-hint">Drag the handles or focus one and press ↑ or ↓ to reorder tabs. Each panel loads when first opened.</p>
    <div data-order></div>`;
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  function save(patch: Partial<DashboardLayout>): void {
    config.layout = normalizeLayout({ ...config.layout, ...patch });
    saveConfigField('layout', config.layout);
    onChange('layout');
  }
  choiceMenu(find('[data-field=density]'), 'aad-st-density', 'Density',
    { compact: 'Compact', default: 'Default', relaxed: 'Relaxed' }, config.layout.density, density => save({ density }));
  const custom = find('[data-custom]');
  const pixels = find<HTMLInputElement>('#aad-st-pixels');
  function syncWidth(): void {
    custom.hidden = config.layout.sidebarWidth === null;
    pixels.value = String(config.layout.sidebarWidth ?? 340);
  }
  choiceMenu(find('[data-field=width]'), 'aad-st-width', 'Sidebar width',
    { auto: 'Adaptive', custom: 'Custom' }, config.layout.sidebarWidth ? 'custom' : 'auto', value => {
      save({ sidebarWidth: value === 'auto' ? null : Number(pixels.value) });
      syncWidth();
    });
  pixels.onchange = () => {
    if (pixels.value) save({ sidebarWidth: Number(pixels.value) });
    syncWidth();
  };
  syncWidth();
  for (const key of ['recent', 'filters'] as const) {
    const input = find<HTMLInputElement>('#aad-st-' + key);
    input.onchange = () => save({ [key]: input.checked });
  }

  const orderHost = find('[data-order]');
  const definition = (id: string) => PANEL_DEFINITIONS.find(panel => panel.id === id)!;
  function defaults(): void {
    const enabled = config.layout.order.filter(id => isPanelEnabled(config.panels, id));
    const choices = { last: 'Last visited', ...Object.fromEntries(enabled.map(id => [id, definition(id).title])) };
    const preferred = config.layout.defaultPanel;
    choiceMenu(find('[data-field=default]'), 'aad-st-default', 'Default panel', choices,
      enabled.includes(preferred) ? preferred : 'last', defaultPanel => save({ defaultPanel })).disabled = !enabled.length;
  }
  defaults();

  let dragged = '';
  function move(id: string, to: number): void {
    const order = config.layout.order.slice();
    const from = order.indexOf(id);
    if (from < 0 || to < 0 || to >= order.length || from === to) return;
    order.splice(from, 1);
    order.splice(to, 0, id);
    save({ order });
    const row = find(`[data-order-id="${id}"]`);
    row.remove();
    orderHost.insertBefore(row, orderHost.children[to] ?? null);
    row.querySelector('button')!.focus();
    defaults();
  }

  for (const id of config.layout.order) {
    const def = definition(id);
    const row = document.createElement('div');
    row.dataset.orderId = id;
    row.innerHTML = `<button type="button" class="aad-icon-btn" draggable="true" aria-label="Move ${def.title} up or down" title="Drag or use ↑ ↓">${ICON_GRIP}</button>
      ${toggleRow('aad-st-panel-' + id, def.title, def.description, isPanelEnabled(config.panels, id))}`;
    orderHost.append(row);
    const input = row.querySelector('input')!;
    input.onchange = () => {
      config.panels = { ...config.panels, [id]: input.checked };
      saveConfigField('panels', config.panels);
      if (!input.checked && id === config.layout.defaultPanel) save({ defaultPanel: 'last' });
      onChange('panels');
      defaults();
    };
    const grip = row.querySelector('button')!;
    grip.onkeydown = event => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      move(id, config.layout.order.indexOf(id) + (event.key === 'ArrowUp' ? -1 : 1));
    };
    grip.ondragstart = event => {
      dragged = id;
      event.dataTransfer!.setData('text/plain', id);
      event.dataTransfer!.effectAllowed = 'move';
    };
    grip.ondragend = () => { dragged = ''; };
    row.ondragover = event => {
      if (!dragged || dragged === id) return;
      event.preventDefault();
      const before = config.layout.order.indexOf(dragged) > config.layout.order.indexOf(id);
      row.dataset.drop = before ? 'before' : 'after';
    };
    row.ondragleave = event => { if (!row.contains(event.relatedTarget as Node | null)) delete row.dataset.drop; };
    row.ondrop = event => {
      event.preventDefault();
      delete row.dataset.drop;
      move(dragged, config.layout.order.indexOf(id));
      dragged = '';
    };
  }
}
