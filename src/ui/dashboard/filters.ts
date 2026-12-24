import { renderEmptyState } from './empty-state';
import { esc } from '../../utils/helpers';

type Filter = [value: string, label: string, tone?: 'success' | 'danger' | 'attention'];

/** Keep list nodes (including live CI buttons) and filter only the rows already fetched. */
export function createFilters(el: HTMLElement, choices: Filter[], limit = Infinity) {
  let selected = 'all';
  let extraMatch: (index: number) => boolean = () => true;
  let resetExtra = () => {};
  let extraActive = () => false;

  function buttons(total: number): string {
    const all: Filter = ['all', `All ${total}`];
    return `<div class="aad-filters" role="group" aria-label="Filter results">${[all, ...choices].map(([value, label, tone]) =>
      `<button type="button" data-filter="${value}" aria-pressed="${selected === value}">${tone ? `<i class="aad-dot--${tone}"></i>` : ''}${esc(label)}</button>`).join('')}</div>`;
  }

  function apply(): void {
    const list = el.querySelector<HTMLElement>('.aad-list');
    if (!list) return;
    el.querySelector<HTMLElement>('[data-filter="all"]')?.setAttribute('aria-pressed', String(selected === 'all' && !extraActive()));
    const rows = [...list.querySelectorAll<HTMLElement>('.aad-pr-row')];
    let matches = 0;
    rows.forEach((row, index) => {
      const match = (selected === 'all' || row.dataset.groups?.split(' ').includes(selected)) && extraMatch(index);
      if (match) matches++;
      row.hidden = !match || matches > limit;
    });
    const more = el.querySelector<HTMLElement>('.aad-hint--center');
    if (more) more.hidden = selected !== 'all' || matches !== rows.length;
    let empty = el.querySelector<HTMLElement>('[data-no-match]');
    if (matches) { empty?.remove(); return; }
    if (!empty) {
      empty = document.createElement('div');
      empty.dataset.noMatch = '';
      empty.setAttribute('role', 'status');
      list.after(empty);
    }
    const loading = ['ready', 'waiting', 'failure'].includes(selected) && rows.some(row => row.dataset.groups === 'loading');
    empty.innerHTML = loading ? '<div class="aad-empty">Checking status…</div>'
      : renderEmptyState({ icon: 'search', title: 'No matches in the loaded results', message: 'Choose All to clear the filters.' });
  }

  function select(value: string): void {
    selected = value;
    el.querySelectorAll<HTMLElement>('[data-filter]').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.filter === selected)));
    if (value === 'all') resetExtra();
    apply();
    const body = el.querySelector('.aad-panel-body');
    if (body) body.scrollTop = 0;
  }
  el.addEventListener('click', event => {
    const value = (event.target as HTMLElement).closest<HTMLElement>('[data-filter]')?.dataset.filter;
    if (value) select(value);
  });
  return {
    buttons, apply, reset: () => select('all'),
    setExtra(match: typeof extraMatch, active: typeof extraActive, reset: typeof resetExtra) {
      extraMatch = match;
      extraActive = active;
      resetExtra = reset;
    },
  };
}
