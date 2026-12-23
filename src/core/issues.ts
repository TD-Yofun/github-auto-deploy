/**
 * Open issues that concern me, from GitHub's issues dashboard or its issue search results.
 *  - assigned: assigned to me (these first).
 *  - created: opened by me and not assigned to me (so the two lists never overlap).
 * Issues that merely mention me, or that I commented on, are left out on purpose: they are noise.
 */
import { fetchEmbeddedPayload, GitHubPageFormatError, LoginRequiredError } from './github';
import { getCurrentLogin } from './organizations';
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
  updatedAt?: string;
  createdAt?: string;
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

async function dashboardIssues(relation: IssueRelation): Promise<IssueList> {
  const payload = await fetchEmbeddedPayload<IssuesPayload>(searchUrl(queries[relation]));
  const content = payload.issuesDashboardSurfaceContentRoute;
  if (!Array.isArray(content?.results)) throw new GitHubPageFormatError();
  const sso = payload.issuesDashboardSurfaceLayoutRoute?.sso?.sso_organizations ?? [];
  const items = content.results
    .filter((r) => !r.itemType || r.itemType === 'issue')
    .map((r): Issue => {
      if (!r.repoNameWithOwner || !r.permalink || !r.title || !r.number) throw new GitHubPageFormatError();
      const [owner, repo] = r.repoNameWithOwner.split('/');
      return {
        owner, repo,
        number: String(r.number),
        title: r.title,
        url: r.permalink,
        updatedAt: r.updatedAt,
        comments: r.commentCount ?? 0,
        labels: (r.labels ?? []).map((l) => l.name ?? '').filter(Boolean),
        relation,
      };
    });
  reportSsoOrganizations(sso.map((o) => ({ login: o.login, name: o.name || o.login })));
  return { items, total: content.pageInfo?.totalCount ?? items.length };
}

interface IssueSearchRoute {
  type: string;
  logged_in?: boolean;
  errors?: unknown[];
  result_count: number;
  results: {
    repo: { repository: { owner_login: string; name: string } };
    number: number;
    hl_title: string;
    labels?: string[];
    num_comments?: number;
    created?: string;
  }[];
}

/** Some versions of /issues serve only the app shell. Global issue search still embeds the hits. */
async function searchIssues(relation: IssueRelation): Promise<IssueList> {
  const login = getCurrentLogin();
  if (!login) throw new LoginRequiredError();
  const query = queries[relation].replace(/@me/g, login);
  const payload = await fetchEmbeddedPayload<{ blackbirdSearchRoute: IssueSearchRoute } | IssueSearchRoute>(
    `/search?q=${encodeURIComponent(query)}&type=issues`,
  );
  const route = 'blackbirdSearchRoute' in payload ? payload.blackbirdSearchRoute : payload;
  if (route?.logged_in === false) throw new LoginRequiredError();
  if (route?.type !== 'issues' || !Array.isArray(route.results) || route.errors?.length) {
    throw new GitHubPageFormatError();
  }

  // Search titles are HTML-escaped and may include GitHub's highlighting tags.
  const decoder = document.createElement('textarea');
  const items = route.results.map((r): Issue => {
    const repository = r.repo?.repository;
    if (!repository?.owner_login || !repository.name || !r.number || !r.hl_title) throw new GitHubPageFormatError();
    const { owner_login: owner, name: repo } = repository;
    decoder.innerHTML = r.hl_title.replace(/<\/?em>/g, '');
    return {
      owner, repo, relation,
      number: String(r.number),
      title: decoder.value,
      url: `https://github.com/${owner}/${repo}/issues/${r.number}`,
      createdAt: r.created,
      comments: r.num_comments ?? 0,
      labels: r.labels ?? [],
    };
  });
  return { items, total: route.result_count ?? items.length };
}

async function search(relation: IssueRelation): Promise<IssueList> {
  try {
    return await dashboardIssues(relation);
  } catch (error) {
    if (!(error instanceof GitHubPageFormatError)) throw error;
    return searchIssues(relation);
  }
}

export async function fetchIssues(): Promise<IssueList> {
  const [assigned, created] = await Promise.all([search('assigned'), search('created')]);
  return { items: [...assigned.items, ...created.items].slice(0, LIMIT), total: assigned.total + created.total };
}
