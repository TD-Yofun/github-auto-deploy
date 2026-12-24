import { saveConfigField, type Config } from '../../core/config';
import { MAX_SIDEBAR, MIN_SIDEBAR, type DashboardLayout } from '../../core/dashboard-layout';
import { ICON_CHEVRON_RIGHT } from '../icons';

/** The grid owns the actual width. Only an explicit resize replaces the adaptive preference. */
export function installSidebar(workspace: HTMLElement, config: Config, input: HTMLInputElement, signal: AbortSignal) {
  const divider = document.createElement('div');
  divider.className = 'aad-divider';
  divider.innerHTML = `<div role="separator" tabindex="0" aria-label="Resize pinned repositories"
    aria-orientation="vertical" aria-valuemin="${MIN_SIDEBAR}" aria-valuemax="${MAX_SIDEBAR}"
    title="Drag or use ← → to resize. Double-click to reset."></div>
    <button type="button">${ICON_CHEVRON_RIGHT}</button>`;
  workspace.querySelector('.aad-sidebar')!.after(divider);
  const handle = divider.querySelector('div')!;
  const button = divider.querySelector('button')!;
  const sidebar = workspace.querySelector<HTMLElement>('.aad-sidebar')!;
  const width = () => Math.round(sidebar.getBoundingClientRect().width);
  const limit = () => Math.min(MAX_SIDEBAR, Math.max(MIN_SIDEBAR, Math.floor(workspace.clientWidth * .4)));
  const clamp = (value: number) => Math.max(MIN_SIDEBAR, Math.min(limit(), Math.round(value)));

  function apply(): void {
    const { sidebarWidth, collapsed } = config.layout;
    workspace.classList.toggle('is-collapsed', collapsed);
    workspace.style.setProperty('--aad-sidebar-width', sidebarWidth ? sidebarWidth + 'px' : null);
    button.title = collapsed ? 'Show pinned repositories' : 'Hide pinned repositories';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-expanded', String(!collapsed));
  }
  function save(patch: Partial<DashboardLayout>): void {
    config.layout = { ...config.layout, ...patch };
    saveConfigField('layout', config.layout);
    apply();
  }
  const observer = new ResizeObserver(() => {
    handle.setAttribute('aria-valuenow', String(width()));
    handle.setAttribute('aria-valuemax', String(limit()));
  });
  observer.observe(sidebar);
  signal.addEventListener('abort', () => observer.disconnect());
  button.onclick = () => save({ collapsed: !config.layout.collapsed });
  handle.ondblclick = () => save({ sidebarWidth: null });
  handle.onkeydown = event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    save({ sidebarWidth: clamp(width() + (event.key === 'ArrowLeft' ? -10 : 10)) });
  };
  let start = 0;
  let moved = false;
  handle.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary) return;
    start = event.clientX - width();
    moved = false;
    handle.setPointerCapture(event.pointerId);
  };
  handle.onpointermove = event => {
    if (!handle.hasPointerCapture(event.pointerId)) return;
    moved = true;
    workspace.style.setProperty('--aad-sidebar-width', clamp(event.clientX - start) + 'px');
  };
  handle.onpointerup = event => {
    if (moved && handle.hasPointerCapture(event.pointerId)) save({ sidebarWidth: clamp(event.clientX - start) });
  };
  handle.onpointercancel = apply;
  document.addEventListener('keydown', event => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.code !== 'KeyK' ||
        event.defaultPrevented || event.isComposing || !workspace.isConnected ||
        document.querySelector('.aad-modal-overlay, dialog[open], [aria-modal="true"]:not([hidden])') ||
        (event.target as HTMLElement).closest('input, textarea, select, [contenteditable], [role="textbox"]')) return;
    event.preventDefault();
    if (config.layout.collapsed) save({ collapsed: false });
    input.focus();
    input.select();
  }, { signal });
  return apply;
}
