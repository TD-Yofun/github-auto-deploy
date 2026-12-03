/**
 * Confirmation dialog for destructive actions. Resolves true only on an explicit confirm; Esc, the
 * backdrop and Cancel resolve false. Focus starts on Cancel so a stray Enter never destroys data.
 */
import { esc } from '../utils/helpers';
import { lockScroll, unlockScroll } from './scroll-lock';

const OVERLAY_ID = 'aad-confirm-overlay';

export interface ConfirmOptions {
  title: string;
  /** Plain text; `detail` (optional) is shown muted below it. */
  message: string;
  detail?: string;
  confirmLabel?: string;
  /** Red confirm button (default true: this dialog exists for destructive actions). */
  danger?: boolean;
}

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  document.getElementById(OVERLAY_ID)?.remove();
  const lastFocus = document.activeElement as HTMLElement | null;
  const { title, message, detail, confirmLabel = 'Confirm', danger = true } = options;

  const overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  overlay.className = 'aad-modal-overlay';
  overlay.innerHTML = `<div class="aad-modal aad-modal--sm" role="alertdialog" aria-modal="true" aria-labelledby="aad-confirm-title" aria-describedby="aad-confirm-message">
    <div class="aad-modal-header"><div class="aad-modal-heading"><h2 id="aad-confirm-title">${esc(title)}</h2></div></div>
    <div class="aad-confirm-body"><p id="aad-confirm-message">${esc(message)}</p>${detail ? `<p class="aad-hint">${esc(detail)}</p>` : ''}</div>
    <div class="aad-confirm-actions">
      <button type="button" class="aad-btn" data-cancel>Cancel</button>
      <button type="button" class="aad-btn ${danger ? 'aad-btn--danger' : 'aad-btn--primary'}" data-confirm>${esc(confirmLabel)}</button>
    </div>
  </div>`;

  return new Promise<boolean>((resolve) => {
    const finish = (result: boolean): void => {
      document.removeEventListener('keydown', onKeydown, true);
      overlay.remove();
      unlockScroll();
      lastFocus?.focus?.();
      resolve(result);
    };
    function onKeydown(event: KeyboardEvent): void {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(false); return; }
      if (event.key !== 'Tab') return;
      // Keep focus inside the dialog.
      const buttons = [...overlay.querySelectorAll<HTMLElement>('button')];
      const index = buttons.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length;
      event.preventDefault();
      buttons[next].focus();
    }
    overlay.addEventListener('mousedown', (event) => { if (event.target === overlay) finish(false); });
    overlay.querySelector('[data-cancel]')!.addEventListener('click', () => finish(false));
    overlay.querySelector('[data-confirm]')!.addEventListener('click', () => finish(true));
    document.body.appendChild(overlay);
    lockScroll();
    document.addEventListener('keydown', onKeydown, true);
    overlay.querySelector<HTMLElement>('[data-cancel]')!.focus();
  });
}
