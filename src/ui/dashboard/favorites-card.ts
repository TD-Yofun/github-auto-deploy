/**
 * Pinned repositories (the dashboard's own list; GitHub stars live in the Starred panel): tabs by tag (All first), filter by typing, add by typing owner/repo + Enter
 * (or the pin in the search), tag from the tag button on a row, reorder by dragging the handle or with
 * ↑/↓ on it. The stored order is the displayed order.
 *
 * Tags are edited in a small popover anchored to the row's tag button (closes on outside click / Esc).
 *
 * A row shows only the repository name and its tags; the drag handle, PR / Actions shortcuts and
 * the tag / remove buttons appear on hover or keyboard focus, so the list stays quiet.
 */
import {
  addTag, getFavorites, getTags, hasTag, listTags, MAX_TAG_LENGTH, moveFavorite,
  removeFavorite, removeTag, subscribeFavorites,
} from '../../core/favorites';
import { esc } from '../../utils/helpers';
import { confirmDialog } from '../confirm';
import { ICON_CHEVRON_RIGHT, ICON_REPO, ICON_GRIP, ICON_PIN, ICON_PLAY_CIRCLE, ICON_PULL, ICON_TAG } from '../icons';
import { renderEmptyState } from './empty-state';
import { clearRecent, recentRepositories } from '../../core/recent';
import { createSearchBox } from './search-box';
import { togglePin } from './pin';

export function createFavoritesCard(organizations: () => string, signal: AbortSignal) {
  const el = document.createElement('section');
  el.className = 'aad-card aad-sidebar';
  el.innerHTML = `<header class="aad-card-header"><h2><span class="aad-title-icon">${ICON_PIN}</span>Pinned repositories<span class="aad-count" data-count></span></h2></header>
    <div class="aad-sidebar-tools">
      <div class="aad-tabs-wrap"><div class="aad-tabs" role="tablist" aria-label="Filter pinned repositories by tag" data-tabs></div></div>
    </div>
    <div class="aad-card-body">
      <div data-list></div>
      <section class="aad-recent" hidden>
        <div><button type="button" data-recent-toggle>${ICON_CHEVRON_RIGHT} Recently opened</button>
          <button type="button" data-clear class="aad-link" title="Clear recently opened repositories">Clear</button></div>
        <div data-history></div>
      </section>
    </div>`;

  const recent = el.querySelector<HTMLElement>('.aad-recent')!;
  const history = recent.querySelector<HTMLElement>('[data-history]')!;
  const toggle = recent.querySelector<HTMLButtonElement>('[data-recent-toggle]')!;
  let showRecent = true;
  let folded = GM_getValue('dashboard_history_folded', false);
  const list = el.querySelector<HTMLElement>('[data-list]')!;
  const count = el.querySelector<HTMLElement>('[data-count]')!;
  const tabs = el.querySelector<HTMLElement>('[data-tabs]')!;

  /** Selected tag tab; null is "All". Not persisted: the card always opens on All. */
  let activeTag: string | null = null;
  const search = createSearchBox(organizations, () => activeTag, signal);
  el.querySelector('.aad-sidebar-tools')!.prepend(search.el);
  list.before(search.results);
  /** Repository whose tag popover is open. */
  let editing: string | null = null;
  /** Repository to re-focus after a keyboard move re-rendered the list. */
  let refocus: string | null = null;
  /** Put the cursor back in the tag input after a re-render (adding several tags in a row). */
  let refocusEditor = false;

  // The tag editor: a fixed-position popover so the card's own scrolling and clipping cannot cut it off.
  const pop = document.createElement('div');
  pop.className = 'aad-tag-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Edit tags');
  pop.hidden = true;
  el.append(pop);

  const anchorOf = (name: string | null): HTMLElement | null =>
    name ? list.querySelector<HTMLElement>(`[data-edit-tags="${CSS.escape(name)}"]`) : null;

  function closePopover(): void {
    if (editing === null) return;
    editing = null;
    renderList();
    renderPopover();
  }

  /** Under the tag button, right-aligned to it; above it when there is no room below. */
  function placePopover(anchor: HTMLElement): void {
    const a = anchor.getBoundingClientRect();
    const body = el.querySelector<HTMLElement>('.aad-card-body')!.getBoundingClientRect();
    if (a.bottom < body.top || a.top > body.bottom) { closePopover(); return; } // scrolled out of the card
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const left = Math.min(Math.max(8, a.right - w), window.innerWidth - w - 8);
    let top = a.bottom + 6;
    if (top + h > window.innerHeight - 8 && a.top - 6 - h > 8) top = a.top - 6 - h;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }

  function renderPopover(): void {
    const anchor = anchorOf(editing);
    if (!editing || !anchor) {
      editing = null;
      pop.hidden = true;
      pop.innerHTML = '';
      return;
    }
    const typed = pop.querySelector<HTMLInputElement>('[data-tag-input]')?.value ?? '';
    pop.innerHTML = editorHtml(editing);
    const field = pop.querySelector<HTMLInputElement>('[data-tag-input]')!;
    if (typed && !refocusEditor) field.value = typed; // a re-render must not eat what is being typed
    pop.hidden = false;
    placePopover(anchor);
    if (refocusEditor) { field.focus(); refocusEditor = false; }
  }

  const reposition = (): void => {
    if (!el.isConnected || editing === null) return;
    const anchor = anchorOf(editing);
    if (anchor) placePopover(anchor); else closePopover();
  };
  window.addEventListener('scroll', reposition, { capture: true, signal });
  window.addEventListener('resize', reposition, { signal });
  document.addEventListener('mousedown', (event) => {
    if (editing === null || !el.isConnected) return;
    const target = event.target as HTMLElement;
    if (pop.contains(target) || target.closest('[data-edit-tags]')) return; // the button toggles it itself
    closePopover();
  }, { signal });

  const sameTag = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

  function renderTabs(): void {
    const all = getFavorites();
    const tags = listTags();
    // The selected tag disappears when its last repository loses it (or is removed): back to All.
    if (activeTag && !tags.some((t) => sameTag(t.tag, activeTag!))) activeTag = null;
    const items = [{ tag: null as string | null, label: 'All', count: all.length }, ...tags.map((t) => ({ tag: t.tag as string | null, label: t.tag, count: t.count }))];
    tabs.innerHTML = items.map((item) => {
      const on = item.tag === null ? activeTag === null : activeTag !== null && sameTag(activeTag, item.tag);
      return `<button type="button" role="tab" class="aad-tab${on ? ' is-active' : ''}" data-tab="${item.tag === null ? '' : esc(item.tag)}" aria-selected="${on}" tabindex="${on ? 0 : -1}" title="${item.tag === null ? 'All pinned repositories' : `Tag: ${esc(item.tag)}`}"><span class="aad-tab-label">${esc(item.label)}</span><span class="aad-tab-count">${item.count}</span></button>`;
    }).join('');
    updateFade();
  }

  /** Edge fades tell the user there are more tags to scroll to on that side. */
  function updateFade(): void {
    const max = tabs.scrollWidth - tabs.clientWidth;
    const more = { left: tabs.scrollLeft > 1, right: tabs.scrollLeft < max - 1 };
    tabs.dataset.fade = max <= 1 ? 'none' : more.left && more.right ? 'both' : more.left ? 'left' : more.right ? 'right' : 'none';
  }

  /** Bring the selected tab fully into view (only on selection, so manual scrolling is not undone). */
  function revealActiveTab(): void {
    const tab = tabs.querySelector<HTMLElement>('.aad-tab.is-active');
    if (!tab) return;
    const margin = 32; // clear of the fade
    if (tab.offsetLeft - margin < tabs.scrollLeft) tabs.scrollLeft = Math.max(0, tab.offsetLeft - margin);
    else if (tab.offsetLeft + tab.offsetWidth + margin > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = tab.offsetLeft + tab.offsetWidth + margin - tabs.clientWidth;
    updateFade();
  }

  tabs.addEventListener('scroll', updateFade, { passive: true });
  const observer = new ResizeObserver(updateFade);
  observer.observe(tabs);
  signal.addEventListener('abort', () => observer.disconnect());
  // A plain mouse wheel scrolls the strip sideways while it can; at either end the page scrolls on.
  tabs.addEventListener('wheel', (event) => {
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || tabs.scrollWidth <= tabs.clientWidth) return;
    const max = tabs.scrollWidth - tabs.clientWidth;
    if (event.deltaY > 0 ? tabs.scrollLeft >= max - 1 : tabs.scrollLeft <= 0) return;
    event.preventDefault();
    // Wheel deltas are pixels, lines (some mice / Firefox) or pages.
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? tabs.clientWidth : 1;
    tabs.scrollLeft += event.deltaY * unit;
  }, { passive: false });

  function editorHtml(name: string): string {
    const own = getTags(name);
    const suggestions = listTags().filter((t) => !own.some((o) => sameTag(o, t.tag)));
    return `<div class="aad-tag-editor">
      <div class="aad-tag-title">Tags · <span>${esc(name.split('/')[1] ?? name)}</span></div>
      ${own.length ? `<div class="aad-tag-list">${own.map((t) => `<span class="aad-tag aad-tag--removable">${esc(t)}<button type="button" data-remove-tag="${esc(t)}" data-repo="${esc(name)}" title="Remove tag ${esc(t)}" aria-label="Remove tag ${esc(t)}">×</button></span>`).join('')}</div>` : ''}
      <input class="aad-tag-input" type="text" data-tag-input="${esc(name)}" maxlength="${MAX_TAG_LENGTH}" placeholder="Add a tag and press Enter" aria-label="Add a tag to ${esc(name)}" autocomplete="off" spellcheck="false">
      ${suggestions.length ? `<div class="aad-tag-list aad-tag-suggestions"><span class="aad-hint">Existing:</span>${suggestions.map((t) => `<button type="button" class="aad-tag" data-add-tag="${esc(t.tag)}" data-repo="${esc(name)}" title="Add tag ${esc(t.tag)}">+ ${esc(t.tag)}</button>`).join('')}</div>` : ''}
    </div>`;
  }

  function renderRecent(): void {
    const names = showRecent ? recentRepositories() : [];
    recent.hidden = !names.length;
    history.hidden = folded;
    toggle.setAttribute('aria-expanded', String(!folded));
    history.innerHTML = names.map(name => `<div>${ICON_REPO}
      <a href="https://github.com/${esc(name)}" title="${esc(name)}" target="_blank" rel="noopener">${esc(name)}</a>
      <button type="button" class="aad-icon-btn" data-recent-pin="${esc(name)}" title="Pin ${esc(name)}">${ICON_PIN}</button>
    </div>`).join('');
  }
  toggle.onclick = () => {
    folded = !folded;
    GM_setValue('dashboard_history_folded', folded);
    renderRecent();
  };
  recent.querySelector<HTMLButtonElement>('[data-clear]')!.onclick = async () => {
    const confirmed = await confirmDialog({
      title: 'Clear recently opened repositories?',
      message: 'This clears local history for this account. Pinned repositories and tags are kept.',
      confirmLabel: 'Clear',
    });
    if (confirmed) { clearRecent(); renderRecent(); }
  };
  history.onclick = event => {
    const pin = (event.target as HTMLElement).closest<HTMLElement>('[data-recent-pin]')?.dataset.recentPin;
    if (pin) void togglePin(pin, activeTag);
  };

  function render(): void {
    renderList();
    renderPopover();
    renderRecent();
    search.render();
  }

  function renderList(): void {
    const all = getFavorites();
    renderTabs();
    const shown = activeTag ? all.filter((f) => hasTag(f, activeTag!)) : all;
    count.textContent = all.length ? String(all.length) : '';

    if (shown.length === 0) {
      list.innerHTML = renderEmptyState({ icon: 'pin', title: 'No pinned repositories yet', message: 'Click the pin on a search result, or type owner/repo above and press Enter.' });
      return;
    }
    // Rows of a filtered or tagged list do not map onto positions of the full list, so reordering is off.
    const sortable = !activeTag && all.length > 1;
    list.innerHTML = `<ul class="aad-list">${shown.map((name) => {
      const tags = getTags(name);
      const open = editing !== null && editing.toLowerCase() === name.toLowerCase();
      return `<li class="aad-fav-row${open ? ' is-editing' : ''}" data-name="${esc(name)}">
      <div class="aad-fav-line">
      ${sortable ? `<button type="button" class="aad-grip" data-grip="${esc(name)}" title="Drag to reorder (or use ↑ ↓)" aria-label="Reorder ${esc(name)}: drag, or press Arrow Up or Arrow Down">${ICON_GRIP}</button>` : ''}
      <div class="aad-fav-main">
        <a class="aad-fav-name" href="https://github.com/${esc(name)}" title="${esc(name)}" target="_blank" rel="noopener"><span class="aad-fav-owner">${esc(name.split('/')[0])}/</span>${esc(name.split('/')[1])}</a>
        ${tags.length ? `<span class="aad-fav-tags">${tags.map((t) => `<button type="button" class="aad-tag" data-tag-chip="${esc(t)}" title="Show tag ${esc(t)}">${esc(t)}</button>`).join('')}</span>` : ''}
      </div>
      <div class="aad-fav-actions">
        <a class="aad-icon-btn" href="https://github.com/${esc(name)}/pulls" target="_blank" rel="noopener" title="Pull requests" aria-label="Pull requests of ${esc(name)}">${ICON_PULL}</a>
        <a class="aad-icon-btn" href="https://github.com/${esc(name)}/actions" target="_blank" rel="noopener" title="Actions" aria-label="Actions of ${esc(name)}">${ICON_PLAY_CIRCLE}</a>
        <button type="button" class="aad-icon-btn${open ? ' is-on' : ''}" data-edit-tags="${esc(name)}" aria-expanded="${open}" title="Edit tags" aria-label="Edit tags of ${esc(name)}">${ICON_TAG}</button>
        <button type="button" class="aad-icon-btn" data-remove="${esc(name)}" title="Unpin" aria-label="Unpin ${esc(name)}">×</button>
      </div>
      </div>
    </li>`;
    }).join('')}</ul>`;

    if (refocus) {
      list.querySelector<HTMLElement>(`[data-grip="${CSS.escape(refocus)}"]`)?.focus();
      refocus = null;
    }
  }

  // ── Drag and drop (HTML5). Rows become draggable only while the handle is pressed, so the
  //    links and text inside a row can still be selected and clicked normally. ──
  let dragged: string | null = null;
  let dropPosition = -1;

  const rows = (): HTMLElement[] => [...list.querySelectorAll<HTMLElement>('.aad-fav-row')];
  const clearMarkers = (): void => rows().forEach((r) => r.classList.remove('is-dragging', 'is-drop-before', 'is-drop-after'));
  const endDrag = (): void => {
    rows().forEach((r) => { r.draggable = false; });
    clearMarkers();
    dragged = null;
    dropPosition = -1;
  };

  list.addEventListener('mousedown', (event) => {
    const grip = (event.target as HTMLElement).closest('.aad-grip');
    if (grip) grip.closest<HTMLElement>('.aad-fav-row')!.draggable = true;
  });
  list.addEventListener('mouseup', () => rows().forEach((r) => { r.draggable = false; }));

  list.addEventListener('dragstart', (event) => {
    const row = (event.target as HTMLElement).closest<HTMLElement>('.aad-fav-row');
    if (!row || !event.dataTransfer) return;
    dragged = row.dataset.name ?? null;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', dragged ?? '');
    row.classList.add('is-dragging');
  });

  list.addEventListener('dragover', (event) => {
    if (!dragged) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    const all = rows();
    // The gap nearest to the pointer: before the first row whose midpoint is below it.
    let position = all.length;
    for (let i = 0; i < all.length; i++) {
      const box = all[i].getBoundingClientRect();
      if (event.clientY < box.top + box.height / 2) { position = i; break; }
    }
    if (position === dropPosition) return;
    dropPosition = position;
    all.forEach((r) => r.classList.remove('is-drop-before', 'is-drop-after'));
    if (position < all.length) all[position].classList.add('is-drop-before');
    else all[all.length - 1].classList.add('is-drop-after');
  });

  list.addEventListener('drop', (event) => {
    if (!dragged) return;
    event.preventDefault();
    const name = dragged;
    const position = dropPosition;
    endDrag();
    if (position >= 0) moveFavorite(name, position);
  });
  list.addEventListener('dragend', endDrag);

  // ── Keyboard: ↑ / ↓ on a focused handle moves that favorite one place. ──
  list.addEventListener('keydown', (event) => {
    const grip = (event.target as HTMLElement).closest<HTMLElement>('.aad-grip');
    if (!grip || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const name = grip.dataset.grip!;
    const index = getFavorites().findIndex((f) => f.toLowerCase() === name.toLowerCase());
    refocus = name;
    // Positions are gaps: one place up is the gap before the previous row, one down is after the next.
    moveFavorite(name, event.key === 'ArrowUp' ? index - 1 : index + 2);
    if (refocus) { // nothing moved (already at the edge): no re-render happened
      grip.focus();
      refocus = null;
    }
  });

  /** Unpinning also drops the tags, so it is confirmed. */
  async function confirmRemove(name: string): Promise<void> {
    const tags = getTags(name);
    const ok = await confirmDialog({
      title: 'Unpin this repository?',
      message: `${name} will be removed from your pinned repositories.`,
      detail: tags.length ? `Its ${tags.length === 1 ? 'tag' : 'tags'} (${tags.join(', ')}) will be removed too.` : undefined,
      confirmLabel: 'Unpin',
    });
    if (ok) removeFavorite(name);
  }

  const selectTab = (tag: string | null): void => {
    activeTag = tag;
    editing = null;
    render();
    revealActiveTab();
  };

  el.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const get = (attr: string) => target.closest<HTMLElement>(`[${attr}]`);

    const tab = get('data-tab');
    if (tab) { selectTab(tab.dataset.tab ? tab.dataset.tab : null); return; }
    const chip = get('data-tag-chip');
    if (chip) { selectTab(chip.dataset.tagChip ?? null); return; }

    const remove = get('data-remove')?.dataset.remove;
    if (remove) { void confirmRemove(remove); return; }

    const edit = get('data-edit-tags')?.dataset.editTags;
    if (edit) {
      editing = editing && editing.toLowerCase() === edit.toLowerCase() ? null : edit;
      refocusEditor = editing !== null;
      render();
      if (editing === null) anchorOf(edit)?.focus();
      return;
    }
    const removeFrom = get('data-remove-tag');
    if (removeFrom) { refocusEditor = true; removeTag(removeFrom.dataset.repo!, removeFrom.dataset.removeTag!); return; }
    const suggestion = get('data-add-tag');
    if (suggestion) { refocusEditor = true; addTag(suggestion.dataset.repo!, suggestion.dataset.addTag!); }
  });

  // Tag input: Enter adds, Esc closes the editor.
  el.addEventListener('keydown', (event) => {
    const field = (event.target as HTMLElement).closest<HTMLInputElement>('[data-tag-input]');
    if (field) {
      if (event.key === 'Enter') {
        event.preventDefault();
        refocusEditor = true;
        if (!addTag(field.dataset.tagInput!, field.value)) { refocusEditor = false; field.value = ''; }
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        const name = editing;
        editing = null;
        render();
        if (name) list.querySelector<HTMLElement>(`[data-edit-tags="${CSS.escape(name)}"]`)?.focus();
      }
      return;
    }
    // Tabs: ←/→ and Home/End move the selection (roving tabindex), like the settings menu.
    const tab = (event.target as HTMLElement).closest<HTMLElement>('.aad-tab');
    if (!tab) return;
    const buttons = [...tabs.querySelectorAll<HTMLElement>('.aad-tab')];
    const index = buttons.indexOf(tab);
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : event.key === 'ArrowRight' ? (index + 1) % buttons.length : event.key === 'ArrowLeft' ? (index - 1 + buttons.length) % buttons.length : -1;
    if (target < 0) return;
    event.preventDefault();
    const next = buttons[target].dataset.tab;
    selectTab(next ? next : null);
    tabs.querySelector<HTMLElement>('.aad-tab.is-active')?.focus({ preventScroll: true });
  });

  signal.addEventListener('abort', subscribeFavorites(render));
  render();
  return { el, search, refresh: render, setRecent(enabled: boolean) { showRecent = enabled; renderRecent(); } };
}
