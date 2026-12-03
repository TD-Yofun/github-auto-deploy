/**
 * Repositories the signed-in user starred on GitHub — the "Stars" tab of their profile, read from
 * the HTML of `/<login>?tab=stars` (first page, 30 repositories, in GitHub's default order).
 * Not to be confused with the dashboard's own "Pinned" list (`core/favorites.ts`).
 */
import { fetchHtml } from './github';

export interface StarredRepository {
  owner: string;
  name: string;
  fullName: string;
  url: string;
  description: string;
  language: string;
  /** GitHub's formatted count, e.g. "3,023". */
  stars: string;
  updatedAt: string;
}

export const starredViewAllUrl = (login: string): string => `https://github.com/${encodeURIComponent(login)}?tab=stars`;

export async function fetchStarred(login: string): Promise<StarredRepository[]> {
  const doc = await fetchHtml(`/${encodeURIComponent(login)}?tab=stars`);
  const rows = [...doc.querySelectorAll<HTMLElement>('#user-starred-repos div.col-12.d-block')];
  const items = rows.flatMap((row): StarredRepository[] => {
    const href = row.querySelector('h3 a')?.getAttribute('href') ?? '';
    const [, owner, name] = href.match(/^\/([^/]+)\/([^/?#]+)/) ?? [];
    if (!owner || !name) return [];
    return [{
      owner, name,
      fullName: `${owner}/${name}`,
      url: `https://github.com/${owner}/${name}`,
      description: row.querySelector('p[class*="col-9"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      language: row.querySelector('[itemprop="programmingLanguage"]')?.textContent?.trim() ?? '',
      stars: row.querySelector('a[href$="/stargazers"]')?.textContent?.trim() ?? '',
      updatedAt: row.querySelector('relative-time')?.getAttribute('datetime') ?? '',
    }];
  });
  // An empty list is a valid answer (nothing starred); a page without the list is not.
  if (items.length === 0 && !doc.querySelector('#user-starred-repos')) throw new Error('Unexpected GitHub page format');
  return items;
}
