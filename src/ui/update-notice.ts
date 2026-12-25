/** "Update required" notice, shared by the run panel and the settings dialog. */
import { INSTALL_URL, type VersionCheckResult } from '../core/version-check';
import { esc } from '../utils/helpers';
import { ICON_ARROW_RIGHT, ICON_DOWNLOAD, ICON_EXTERNAL } from './icons';

export function renderUpdateNotice(v: VersionCheckResult): string {
  const notes = v.releaseNotes
    ? `<details open class="aad-version-notes">
         <summary>更新内容</summary>
         <div tabindex="0">${esc(v.releaseNotes)}</div>
       </details>`
    : '';
  return `<div class="aad-version-body">
      <div class="aad-version-compare">
        <div>当前版本<strong>v${esc(v.current)}</strong></div>
        <span>${ICON_ARROW_RIGHT}</span>
        <div>最新版本<strong>v${esc(v.latest)}</strong></div>
      </div>
      <p>脚本功能已暂停。请在 Tampermonkey 中确认更新，完成后刷新此页即可继续使用。</p>
      ${notes}
    </div>
    <div class="aad-version-actions">
      <a href="${esc(v.releaseUrl)}" target="_blank" rel="noopener" class="aad-version-release">查看发布说明${ICON_EXTERNAL}</a>
      <a href="${esc(INSTALL_URL)}" target="_blank" rel="noopener" class="aad-version-install">${ICON_DOWNLOAD}立即更新</a>
    </div>`;
}
