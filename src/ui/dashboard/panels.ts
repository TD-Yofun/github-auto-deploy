/** The work-queue panels of the dashboard: what the settings list and what the workspace builds. */
export interface PanelDefinition {
  id: string;
  title: string;
  /** Shown under the switch in the settings. */
  description: string;
}

export const PANEL_DEFINITIONS: PanelDefinition[] = [
  { id: 'mine', title: 'My pull requests', description: 'Your open pull requests with merge, CI and review status.' },
  { id: 'review', title: 'Review requested', description: 'Pull requests waiting for your review.' },
  { id: 'issues', title: 'Issues', description: 'Open issues assigned to you or created by you.' },
  { id: 'starred', title: 'Starred', description: 'Repositories you starred on GitHub (the latest page of your stars). Pin any of them to your dashboard.' },
  { id: 'contributions', title: 'Contributions', description: 'Your contribution graph for the last year, like the one on your profile.' },
];
