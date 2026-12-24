import { esc } from '../utils/helpers';
import { CHECK_ICONS, ICON_CHEVRON_RIGHT } from './icons';

/** An on/off setting as a switch. A real checkbox stays underneath (role=switch) for keyboard and screen readers. */
export function toggleRow(id: string, label: string, description: string, checked: boolean): string {
  return `<div class="aad-st-row">
    <div class="aad-st-label"><label for="${id}">${label}</label><p>${description}</p></div>
    <div class="aad-st-control"><span class="aad-switch"><input id="${id}" type="checkbox" role="switch" ${checked ? 'checked' : ''}><span class="aad-switch-track" aria-hidden="true"></span></span></div>
  </div>`;
}

/** Select-only combobox. Keep focus on the trigger until a choice is committed. */
export function choiceMenu<T extends string>(
  host: HTMLElement, id: string, label: string, choices: Record<T, string>,
  initial: T, onSelect: (value: T) => void,
): HTMLButtonElement {
  const keys = Object.keys(choices) as T[];
  let selected = keys.indexOf(initial);
  let cursor = selected;
  host.innerHTML = `
    <button type="button" id="${id}" role="combobox" aria-label="${esc(label)}"
      aria-controls="${id}-list" aria-expanded="false" aria-haspopup="listbox">
      <span>${esc(choices[initial])}</span>${ICON_CHEVRON_RIGHT}
    </button>
    <div id="${id}-list" role="listbox" aria-label="${esc(label)}" hidden>
      ${keys.map((key, i) => `<div role="option" id="${id}-${i}" aria-selected="${i === selected}">
        ${CHECK_ICONS.success}${esc(choices[key])}</div>`).join('')}
    </div>`;
  const button = host.querySelector('button')!;
  const list = host.querySelector<HTMLElement>('[role=listbox]')!;
  const items = [...list.querySelectorAll<HTMLElement>('[role=option]')];

  function highlight(index: number) {
    items[cursor].classList.remove('is-highlighted');
    cursor = index;
    items[cursor].classList.add('is-highlighted');
    button.setAttribute('aria-activedescendant', items[cursor].id);
  }

  function open() {
    button.focus({ preventScroll: true });
    const pane = host.closest('.aad-st-content, .aad-work')!.getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    list.hidden = false;
    list.style.maxHeight = '';
    const below = pane.bottom - rect.bottom;
    const above = rect.top - pane.top;
    const up = below < list.scrollHeight + 8 && above > below;
    list.classList.toggle('opens-up', up);
    list.style.maxHeight = `${Math.max(32, (up ? above : below) - 8)}px`;
    button.setAttribute('aria-expanded', 'true');
    highlight(selected);
    list.scrollTop = items[selected].offsetTop - list.clientHeight / 2;
  }

  function close() {
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-activedescendant');
  }

  function commit(index: number) {
    close();
    if (selected === index) return;
    items[selected].setAttribute('aria-selected', 'false');
    selected = index;
    items[selected].setAttribute('aria-selected', 'true');
    button.querySelector('span')!.textContent = choices[keys[selected]];
    onSelect(keys[selected]);
  }

  button.onclick = () => list.hidden ? open() : close();
  button.onblur = close;
  list.onmousedown = event => event.preventDefault();
  items.forEach((item, i) => {
    item.addEventListener('mousemove', () => { if (i !== cursor) highlight(i); });
    item.addEventListener('click', () => commit(i));
  });
  button.onkeydown = event => {
    const key = event.key;
    if (key === 'Escape' && !list.hidden) {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      if (list.hidden) open();
      else commit(cursor);
      return;
    }
    const step = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0;
    if (!step && key !== 'Home' && key !== 'End') return;
    event.preventDefault();
    if (list.hidden) open();
    const last = keys.length - 1;
    highlight(key === 'Home' ? 0 : key === 'End' ? last : Math.max(0, Math.min(last, cursor + step)));
    items[cursor].scrollIntoView({ block: 'nearest' });
  };
  return button;
}
