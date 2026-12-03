/**
 * Open issues that concern me, from the embedded JSON of GitHub's issues dashboard (`/issues?q=…`,
 * the same data source as `/pulls/search` for pull requests).
 *  - assigned: assigned to me (these first).
 *  - created: opened by me and not assigned to me (so the two lists never overlap).
 * Issues that merely mention me, or that I commented on, are left out on purpose: they are noise.
 */
import { fetchEmbeddedPayload } from './github';
import { reportSsoOrganizations } from './sso';

export type IssueRelation = 'assigned' | 'created';

const BASE = 'is:issue state:open archived:false sort:updated-desc';
const queries: Record<IssueRelation, string> = {
  assigned: `${BASE} assignee:@me`,
  created: `${BASE} author:@me -assignee:@me`,
};

export interface Issue {
  owner: string;
  repo: string;
  number: string;
  title: string;
  url: string;
  updatedAt: string;
  comments: number;
  labels: string[];
  relation: IssueRelation;
}

export interface IssueList {
  items: Issue[];
  total: number;
}

const searchUrl = (query: string): string => `/issues?q=${encodeURIComponent(query)}`;

/** "View all": the issues GitHub itself lists as assigned to me. */
export const issuesViewAllUrl = (): string => '/issues/assigned';

interface RawIssue {
  itemType?: string;
  permalink: string;
  repoNameWithOwner: string;
  number: number;
  title: string;
  updatedAt?: string;
  commentCount?: number;
  labels?: { name?: string }[];
}

interface IssuesPayload {
  issuesDashboardSurfaceContentRoute: { results: RawIssue[]; pageInfo?: { totalCount?: number } };
  issuesDashboardSurfaceLayoutRoute?: { sso?: { sso_organizations?: { login: string; name?: string }[] } };
}

const LIMIT = 20;

async function search(relation: IssueRelation): Promise<IssueList> {
  const payload = await fetchEmbeddedPayload<IssuesPayload>(searchUrl(queries[relation]));
  const sso = payload.issuesDashboardSurfaceLayoutRoute?.sso?.sso_organizations ?? [];
  reportSsoOrganizations(sso.map((o) => ({ login: o.login, name: o.name || o.login })));
  const content = payload.issuesDashboardSurfaceContentRoute;
  const items = content.results
    .filter((r) => !r.itemType || r.itemType === 'issue')
    .map((r): Issue => {
      const [owner, repo] = r.repoNameWithOwner.split('/');
      return {
        owner, repo,
        number: String(r.number),
        title: r.title,
        url: r.permalink,
        updatedAt: r.updatedAt || '',
        comments: r.commentCount ?? 0,
        labels: (r.labels ?? []).map((l) => l.name ?? '').filter(Boolean),
        relation,
      };
    });
  return { items, total: content.pageInfo?.totalCount ?? items.length };
}

export async function fetchIssues(): Promise<IssueList> {
  const [assigned, created] = await Promise.all([search('assigned'), search('created')]);
  return { items: [...assigned.items, ...created.items].slice(0, LIMIT), total: assigned.total + created.total };
}
