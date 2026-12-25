/** "Update required" notice, shared by the run panel and the settings dialog. */
import { INSTALL_URL, type VersionCheckResult } from '../core/version-check';
import { esc } from '../utils/helpers';
import { ICON_ARROW_RIGHT, ICON_DOWNLOAD, ICON_EXTERNAL } from './icons';

export function renderUpdateNotice(v: VersionCheckResult): string {
  const notes = v.releaseNotes
    ? `<details open class="aad-version-notes">
         <summary>What's new</summary>
         <div tabindex="0">${esc(v.releaseNotes)}</div>
       </details>`
    : '';
  return `<div class="aad-version-body">
      <div class="aad-version-compare">
        <div>Current version<strong>v${esc(v.current)}</strong></div>
        <span>${ICON_ARROW_RIGHT}</span>
        <div>Latest version<strong>v${esc(v.latest)}</strong></div>
      </div>
      <p>The script is paused. Confirm the update in Tampermonkey, then refresh this page to resume.</p>
      ${notes}
    </div>
    <div class="aad-version-actions">
      <a href="${esc(v.releaseUrl)}" target="_blank" rel="noopener" class="aad-version-release">Release notes${ICON_EXTERNAL}</a>
      <a href="${esc(INSTALL_URL)}" target="_blank" rel="noopener" class="aad-version-install">${ICON_DOWNLOAD}Update now</a>
    </div>`;
}
