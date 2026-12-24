import { historyEnabled } from './config';
import { isFavorite, parseRepository } from './favorites';
import { getCurrentLogin } from './organizations';

const key = (login: string) => 'dashboard_recent_' + login.toLowerCase();
let lastPage = '';

export function recentRepositories(login = getCurrentLogin()): string[] {
  if (!login) return [];
  const names = GM_getValue<unknown>(key(login), []);
  return Array.isArray(names)
    ? names.filter((n): n is string => typeof n === 'string' && parseRepository(n) === n && !isFavorite(n)).slice(0, 5)
    : [];
}

export function clearRecent(): void {
  const login = getCurrentLogin();
  if (login) GM_setValue(key(login), []);
}

/** Match the page metadata against the current URL. Turbo may update them separately. */
export function trackRepository(enabled: boolean): void {
  const login = getCurrentLogin();
  const name = document.querySelector<HTMLMetaElement>('meta[name="octolytics-dimension-repository_nwo"]')?.content;
  if (!enabled || !login || !name || parseRepository(name) !== name ||
      location.pathname.split('/').slice(1, 3).join('/').toLowerCase() !== name.toLowerCase()) {
    lastPage = '';
    return;
  }
  const page = login + '/' + name;
  if (lastPage === page) return;
  lastPage = page;
  if (!historyEnabled() || isFavorite(name)) return;
  const names = recentRepositories(login);
  if (names[0] === name) return;
  GM_setValue(key(login), [name, ...names.filter(n => n.toLowerCase() !== name.toLowerCase())].slice(0, 5));
}
