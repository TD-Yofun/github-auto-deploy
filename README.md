# Auto-Approve Deploy Gates

**English** | [中文](README.zh-CN.md)

A Tampermonkey userscript that automatically approves GitHub Actions deployment gates — no more manual clicking through multi-environment deploy pipelines.

**No GitHub token required.** The script detects the break-glass button via DOM and clicks through the confirmation dialog using your existing browser session.

Built with **Vite + TypeScript**, outputs `build/auto-approve-deploy.user.js` (dev) and `build/auto-approve-deploy.min.user.js` (minified) as bundled userscripts. The `build/` folder is gitignored — artifacts are produced by CI and published to GitHub Releases.

## Features

- **DOM-only auto-approver** — Prefers GitHub's "Review deployments" flow, checks every pending deployment, then clicks "Approve and deploy"; falls back to "Start all waiting jobs"
- **Targets only `Deploy (PRD)` runs** — Activates only when the page header workflow label matches `Deploy (PRD)` (substring match, emoji-prefix tolerant)
- **Auto-stop + summary report** — Reads workflow conclusion from the page status badge (`success`/`failure`/`cancelled`/`timed_out`/`skipped`); stops automatically and generates a report
- **Desktop notification** — `GM_notification` pops a system notification when a run reaches a terminal state (click to focus the tab)
- **Copy report as Markdown** — One-click copy of the execution report to clipboard
- **Pause / Resume** — Suspend monitoring without losing counters or session state
- **Background-tab resistant** — Uses a dedicated Web Worker for the poll timer so browsers don't throttle to ≥1 min in background tabs
- **Watchdog auto-reload** — If no progress for 10 minutes, the page reloads and monitoring resumes from session state
- **Persistent across refreshes** — Counters, event timeline, and logs are restored after page reload via `wasRunning()` detection
- **Logs always persisted** — Per-run log buffer survives refresh; download as `aad-run-<runId>.log` anytime
- **Work dashboard** — Replaces GitHub's home page with pinned repositories, my open PRs (merge / CI / review status), review requests and an organization repository search; SSO-aware
- **bfcache safe** — `pageshow.persisted` re-initializes the panel after browser back/forward navigation
- **Global error capture** — `window.error` and `unhandledrejection` are surfaced into the panel log
- **Version check** — Compares against the latest public userscript release asset; outdated scripts are blocked with a prominent install link
- **Multi-tab safe** — Each tab (different `runId`) operates independently; all state is keyed by `runId`

## Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/) browser extension
2. Click the link below to install the userscript:

   - **[auto-approve-deploy.min.user.js](https://github.com/TD-Yofun/github-auto-deploy/releases/latest/download/auto-approve-deploy.min.user.js)** (recommended)
   - [auto-approve-deploy.user.js](https://github.com/TD-Yofun/github-auto-deploy/releases/latest/download/auto-approve-deploy.user.js) (unminified, for debugging)

3. That's it — no token, no configuration required.

## Usage

1. Navigate to a Deploy (PRD) workflow run (`github.com/{owner}/{repo}/actions/runs/{id}`)
2. The side panel appears on the right edge of the page
3. Click **▶ Start** to begin monitoring
4. The script will:
   - Watch the DOM for "Review deployments", check every pending deployment, and approve it; use "Start all waiting jobs" only as a fallback
   - Poll every `interval` seconds as a fallback
   - Auto-stop and show a summary report when the workflow reaches a terminal state
   - Pop a desktop notification with the outcome

### Controls

| Control | Description |
|---------|-------------|
| **▶ Start / ⏹ Stop** | Toggle monitoring |
| **⏸ Pause / ▶ Resume** | Suspend without losing counters; visible only while running |
| **Download icon** | Download the current run's log file (`aad-run-<runId>.log`) |
| **Settings icon** | Open the settings dialog |
| **📋 Copy MD** | (in summary report) copy the execution report as Markdown |

### Settings

A settings icon is added to GitHub's top header (next to the Issues / Pull requests / Inbox icons); the run panel header and the Tampermonkey menu (**⚙ Settings**) open the same dialog. Changes apply immediately. The dialog has a menu on the left and the selected section on the right: **Monitoring** (polling interval, log hint), **Dashboard** (work dashboard on/off, organizations), **Appearance** (theme and animation) and **About** (version, links); it reopens on the section you used last, and on narrow screens the menu becomes a row of tabs (arrow keys / Home / End switch sections).

**Settings → Appearance** enables **Automatic holiday themes** by default. Each theme runs for 15 days by local date, including the holiday and seven days on either side. Christmas runs from December 18 through January 1. Spring Festival centers on the first day of the Chinese lunar year. GitHub’s default appearance returns between holidays or when you turn the switch off.

Select a preview card to keep a theme year-round and leave automatic mode. The settings button on each holiday card edits that theme without changing the active theme or schedule. Each theme follows GitHub’s light or dark mode. The previous **December only** option becomes automatic, and manual choices are preserved.

- **春节 · Spring Festival** adds a lantern fair, a riverside town, a lion dance headdress, plum blossoms and a 福 charm. Toggle **Red lanterns** and **Fireworks** separately. Use **Plum blossoms** and **Petal coverage** to adjust falling petals.
- **Christmas Eve** adds a snowy valley, lights and an animated cat. Snow always covers the full screen. Your density and wind settings carry over.
- **GitHub default** turns off the theme without clearing your preferences.

**Animations** and the system’s reduced motion preference control animation. Snow and petals stay behind cards, files and code. All artwork is bundled locally.

| Setting | Options |
|---|---|
| Snowfall / Plum blossoms | Off, Light (default), Medium, Heavy |
| Wind | Off for a vertical fall, Gentle, Gusty (default), Strong |
| Wind direction | To the right (default) or to the left. Gusts vary speed while keeping this direction. |
| Snowflake size | Small (4–16 px), Medium (default, 6–24 px), Large (8–32 px) |
| Petal coverage | Full screen (default) or Edges only |

See the [Spring Festival configuration](src/themes/spring-festival/theme.json) and [theme guide](src/themes/README.md) to add a theme.

| Setting | Description |
|---------|-------------|
| **Polling interval** | Fallback poll interval in seconds (5–300, default 15); takes effect on the next tick, even while monitoring |
| **Show log file path** | Toggle the log-file hint in the panel (logs are always persisted regardless) |
| **Work dashboard** | Replace GitHub's home page with the dashboard (off = original page) |
| **Organizations** | Organization logins for repository search, comma separated; empty = detect automatically (your own account is always searched too) |

### Execution Report & Logs

When monitoring stops (workflow finished or manual stop) a report is shown in the panel and saved, so it is still there after a refresh: result, **monitoring time** (pauses excluded — not the workflow's own run time), pause time, number of approvals, **approved environment names**, start/end time and a timeline. **Copy MD** exports the same data as Markdown. Environment names come from the "Review deployments" dialog labels (falling back to the gate id).

Downloaded logs (`aad-run-<runId>.log`) use `[YYYY-MM-DD HH:MM:SS] [level] message`; the panel shows time only. A heartbeat line is logged every 60 seconds regardless of the polling interval.

### Storage Cleanup

Per-run data (log, session, report) is stored in Tampermonkey storage. On startup the script deletes data of runs not touched for 14 days. Data created before this feature existed is kept for 14 days from the first run of this version, then removed.

### Forced Updates

On every GitHub page load the script compares its `@version` with the latest release (cached for 15 minutes). If it is outdated, **all features are disabled** — no monitoring (including resuming after a refresh), no home-page widgets, no settings; the header settings icon shows a red dot and opens an "Update required" dialog with the install link, and the run panel shows the same notice. If the check itself fails (network/GitHub error), the script proceeds so an in-flight deployment is never locked out. A tab that stays open across a new release is only re-checked on the next page load — or immediately via **Settings → About → Check for updates**, which skips the cache, reports "up to date" or a failed check without locking anything, and locks the script on the spot when a newer release exists.

### Panel Interactions

- Click the **◀ AAD** tab on the right edge to expand/collapse the panel
- **▶** button in the header collapses the panel

### Work Dashboard

On `github.com/` the script replaces GitHub's home page with a dashboard (GitHub's own content is only hidden — turn **Work dashboard** off in the settings to get it back):

- **Search bar** — focus it and type to search repositories of your organization(s) **and your own account** in one go (the signed-in user is read from the page, no setting needed); results float over the page, ↑/↓ + Enter open a result, ☆ adds it to the favorites. Organizations are detected automatically (the list GitHub embeds in its home page, then the account switcher, then organizations awaiting SSO), or set in **Settings → Dashboard → Organizations**.
- **Pinned repositories** — your own list, kept by this script (Tampermonkey storage) and unrelated to your GitHub stars — which is why it uses a 📌 pin and not a ☆ with quick links to PRs and Actions. Add with the pin in the search results, or type `owner/repo` (or paste a repository URL) and press Enter; filter by typing. **Tag** a repository with the tag button on its row — it opens a small popover (type a tag and press Enter, or click an existing one; click anywhere else or press Esc to close it); tags show as tabs above the list — **All** is always first and selected by default, then one tab per tag (alphabetical, with counts) in a single row, each tab as wide as its own label, with a visible horizontal scrollbar (mouse wheel, trackpad, drag the bar or arrow keys; a faded edge shows where more tags are), and filtering by text works inside a tab. A row shows only the repository name and its tags; the drag handle (a full-row-height strip in the card's left padding), PR / Actions shortcuts and the tag / remove buttons appear on hover or keyboard focus. Unpinning (×) asks for confirmation first — it also drops the repository's tags (unpinning from the search or the Starred panel only asks when the repository has tags). Adding a repository while a tag tab is selected gives it that tag. **Reorder** by dragging a row's handle (⋮⋮) — or focus the handle and press ↑ / ↓; the order is saved. Handles are only shown on the **All** tab without a text filter.
- **My open pull requests** — with merge status (Ready to merge / Conflicts / Behind base / Blocked), CI status and review status. When a PR is blocked on a review request it says who it waits on (e.g. *Awaiting Talkdesk/industries*); hover a chip for GitHub's own explanation. Click the **CI** chip to open a modal with every check (failed first, then needs-approval, running, passed, skipped), their durations, *Required* badges and links to the logs.
- **Review requested** — what is on your plate as a reviewer: pull requests where you were asked **personally** (`user-review-requested`), plus pull requests you **already started reviewing** that are not approved yet (`reviewed-by:@me`, not yours). Requests that only reached you through a team (e.g. CODEOWNERS) are left out on purpose — in a large organization that is hundreds of pull requests. This card is a plain list (title, repository, author, age); merge/CI/review status is only shown for your own pull requests.
- **Issues** — open issues that concern you: **assigned to you** first, then the ones **you opened** that are not assigned to you (issues that merely mention you are left out on purpose). Each row shows the repository, age, comment count, a relation chip and up to three labels (`+N` for the rest). If GitHub omits the embedded issue list from `/issues?q=…`, the panel uses GitHub issue search and shows the opening time for each result.
- **Starred** — the repositories you **starred on GitHub** (the latest page, 30, from your profile's Stars tab: description, language, star count, last update). This is *not* the Pinned list: a star is GitHub's bookmark, a pin is this dashboard's own shortcut. The pin button at the end of each row pins a starred repository to the sidebar (and shows when it already is).
- **Contributions** — your contribution graph for the last year (the heat map from your profile, read from `/users/<you>/contributions`), the yearly total, and a few numbers: active days, current and longest streak, busiest day. Hover a day for its count.

Empty and error states show an icon, a title and a short message (nothing to review, SSO hiding results, GitHub unreachable…).

Layout: a fixed-width **sidebar** with your pinned repositories (navigation, always visible) next to a **workspace** whose **tabs** hold the work queues — *My pull requests*, *Review requested*, *Issues*, *Starred* and *Contributions*. Count badges (red when something waits for your review) appear once a tab has been opened. The selected tab is remembered. **A panel requests its data only the first time it is shown** (the tab that is showing when the page opens, then each tab you open); closed tabs make no requests. **Settings → Dashboard → Panels** switches each panel on or off — with all of them off, the favorites use the whole width. Below 860 px the sidebar moves above the workspace. A new queue is one entry in `panels` (`dashboard/dashboard.ts`).

The sidebar and list panels share a capped height and scroll independently. My pull requests shows up to 10 entries. Review requested and Issues each show up to 20, with a "Showing N of M" footer for longer lists. The Contributions card fits its content. Its calendar fills the available width and scrolls horizontally on narrow screens, starting at the newest week.

Everything is read from GitHub's own JSON (search page data and the PR page's `page_data/merge_box` and `status_checks`) through your signed-in session; no token is stored or required. Statuses are cached for 2 minutes (per head commit) and the dashboard refreshes when you return to the tab after 3 minutes.

**SSO:** if you are signed in to GitHub but have not authorized an organization's SAML SSO, GitHub returns nothing for its private repositories and pull requests. The dashboard detects this (`sso_organizations` in GitHub's page data) and shows a banner with an **Authorize <org>** button instead of a misleading empty state.

## How It Works

```
                  ┌────────────────────┐
                  │   Page Load (any   │
                  │  github.com page)  │
                  └─────────┬──────────┘
                            │
            ┌───────────────▼───────────────┐
            │ URL = /…/actions/runs/<id>?   │
            │   AND header label matches    │
            │       /Deploy\s*\(PRD\)/      │
            └─┬─────────────────────────────┘
                                  ┌──────────▼───────────────┐
                                  │ Build side panel + log    │
                                  │ store; restore logs;      │
                                  │ resume if previously      │
                                  │ running                   │
                                  └──────────┬────────────────┘
                                             │
                                  ┌──────────▼──────────────┐
                                  │ User clicks ▶ Start     │
                                  └──────────┬──────────────┘
                                             │
                            ┌────────────────▼────────────────┐
                            │ MutationObserver + Worker-based │
                            │ poll loop (interval seconds)    │
                            └────────────────┬────────────────┘
                                             │
                       ┌─────────────────────┼─────────────────────┐
                       │                     │                     │
            ┌──────────▼──────────┐  ┌───────▼───────┐   ┌─────────▼──────────┐
            │ "Review deployments"│  │  Run reached  │   │ No progress for    │
            │ or legacy button    │  │  terminal     │   │ 10 min (watchdog)? │
            │ appears?            │  │  conclusion?  │   └─────────┬──────────┘
            └──────────┬──────────┘  └───────┬───────┘             │ Yes
                       │ Yes                 │ Yes                 ▼
            ┌──────────▼──────────┐  ┌───────▼─────────────┐  ┌─────────────┐
            │ Click → check every │  │ Stop + generate     │  │ location.   │
            │ deployment → approve│  │ summary report →    │  │ reload();   │
            │ enabled dialog      │  │ desktop notification│  │ auto-resume │
            └──────────┬──────────┘  └─────────────────────┘  └─────────────┘
                       │
              ┌────────▼────────┐
              │ Cooldown 5s →   │
              │ continue poll   │
              └─────────────────┘
```

## How Deployment Approval Works

The script prefers GitHub's current review flow:

1. **Click "Review deployments"** → wait for the `js-gates-dialog` dialog → check every `gate_request[]` checkbox → wait for **"Approve and deploy"** to become enabled → click it
2. **Fall back to "Start all waiting jobs"** and its confirmation dialog when the review button is absent
3. If the legacy dialog cannot be completed, use the existing DOM-based fallbacks: programmatic form submission with `gate_request[]` fields collected from the DOM, then a same-origin manual POST using a page CSRF token.

All three rely on your existing browser session cookies — no API token is needed.

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) >= 18.12
- Corepack (bundled with supported Node.js releases)

### Setup

```bash
corepack enable
yarn install
```

### Build

```bash
yarn build        # both dev + minified
yarn build:dev    # dev only
yarn build:prod   # minified only
```

### Watch Mode

```bash
yarn start            # serve the local userscript for direct GitHub debugging
yarn dev              # alias for yarn start
yarn dev:build        # rebuild the development userscript on change
yarn dev:all          # rebuild both on change
yarn preview:ui       # local UI preview (settings dialog, run panel) at http://127.0.0.1:5173
```

For direct GitHub debugging, run `yarn start` and install the local development
userscript once from [http://127.0.0.1:5173/__vite-plugin-monkey.install.user.js](http://127.0.0.1:5173/__vite-plugin-monkey.install.user.js).
After that, refresh any matching GitHub page after changing source files.

### Project Structure

```
src/
  main.ts              ← Entry point — wires modules, page detection, lifecycle
  core/
    report.ts          ← Report data model + Markdown export (core)
    config.ts          ← Persistent config (interval, saveLog hint, panelVisible, homeDashboard, organizations)
    state.ts           ← Runtime state types + watchdog constant
    log-store.ts       ← Always-on log persistence (batch buffer, debounced flush)
    session.ts         ← Session persistence across refreshes
    scheduler.ts       ← Web Worker-based timer (avoids background tab throttling)
    github.ts          ← Same-origin helpers: embedded page JSON, page_data JSON, SSO links
    pull-requests.ts   ← PR lists + CI / review / mergeability status
    issues.ts          ← Open issues assigned to / created by me
    contributions.ts   ← Contribution calendar of the signed-in user (+ streak stats)
    repo-search.ts     ← Repository search over organizations + the signed-in user
    organizations.ts   ← Which organizations to search (setting → GitHub's embedded list → account switcher → SSO list)
    favorites.ts       ← Pinned repositories + tags (GM storage)
    starred.ts         ← Repositories starred on GitHub (profile Stars tab)
    sso.ts             ← Organizations whose SSO is not authorized
    storage-cleanup.ts ← 14-day pruning of per-run storage
    version-check.ts   ← Compare against latest userscript release asset; cache result
  api/
    skip-timers.ts     ← MutationObserver + 3-approach DOM-based clicker
  themes/
    index.ts           ← Discovers bundled themes and creates CSS variables
    calendar.ts        ← Matches local dates to holiday schedules
    spring-festival/   ← Spring Festival artwork and settings
    christmas/         ← theme.json and local SVG artwork
  ui/
    styles.ts          ← Injects compiled Sass through GM_addStyle
    styles.scss        ← Sass entry; partials in styles/ (tokens, components, panel, settings, dashboard)
    settings.ts        ← Header settings entry + settings dialog
    settings-controls.ts ← Switches and custom dropdowns
    theme-settings.ts  ← Theme cards and per-theme controls
    appearance.ts      ← Seasonal theme selection and dashboard scene
    particles.ts       ← Background snow, petals, depth and wind
    confirm.ts         ← Confirmation dialog for destructive actions
    ui.ts              ← Panel build, render, event binding, report rendering
    dashboard/         ← Work dashboard: dashboard.ts (mount), pr-card, issue-panel, starred-panel, contributions-panel, panels, pin, favorites-card, search-box, chips, sso-notice
  utils/
    helpers.ts         ← ts(), esc(), formatDuration()
    url.ts             ← URL parsing + Deploy (PRD) page detection
```

### Build Output

| File | Description |
|------|-------------|
| `build/auto-approve-deploy.user.js` | Dev build — unminified, readable (gitignored) |
| `build/auto-approve-deploy.min.user.js` | Prod build — minified JS + compressed CSS/HTML templates (gitignored) |

### Release Flow

Local: `yarn release patch` (release-it) bumps version, builds, commits, tags. Then `git push --follow-tags origin main` triggers `.github/workflows/release.yml` which creates the GitHub Release and uploads both `.user.js` artifacts. See `.agents/skills/release/SKILL.md` for the full workflow.

## License

MIT
