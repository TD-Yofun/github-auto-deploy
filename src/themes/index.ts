// A theme is a bundled directory. Its folder name is the persistent choice ID.
export interface Theme {
  name: string;
  schedule?: { id: string; name: string; month: number };
  colors: Record<string, [string, string]>;
  artwork: Record<string, string>;
  scene?: string;
  effects?: Record<string, { name: string; description: string }>;
  particles?: {
    name: string;
    coverage: string;
    shapes: string[];
    count: Record<'light' | 'medium' | 'heavy', number>;
    sizePx: [number, number];
    fallPxPerSecond: [number, number];
    windPxPerSecond: Record<'off' | 'gentle' | 'gusty' | 'strong', number>;
  };
}

const definitions = import.meta.glob<Theme>('./*/theme.json', { eager: true, import: 'default' });
const artwork = import.meta.glob<string>('./*/*.svg', { eager: true, query: '?raw', import: 'default' });

export const themeChoices = new Map<string, { name: string; id: string; theme: Theme; month?: number }>();
const rules: string[] = [];

// Choice IDs double as persistent keys and appear in HTML and CSS.
function available(id: string): boolean {
  if (/^[a-z0-9-]+$/.test(id) && id !== 'github' && !themeChoices.has(id)) return true;
  console.warn('[AAD] Invalid or duplicate theme ID', id);
  return false;
}

export function themeAsset(id: string, filename: string): string {
  return artwork[`./${id}/${filename}`];
}

for (const [path, theme] of Object.entries(definitions)) {
  const id = path.split('/')[1];
  if (!available(id)) continue;
  themeChoices.set(id, { name: theme.name, id, theme });
  if (theme.schedule) {
    const { id: choice, month, name } = theme.schedule;
    if (available(choice)) themeChoices.set(choice, { name, id, theme, month });
  }

  const tokens = Object.entries(theme.colors).map(([key, [light, dark]]) =>
    `--aad-theme-${key}:light-dark(${light},${dark});`);
  const assets = { ...theme.artwork };
  theme.particles?.shapes.forEach((file, i) => { assets[`shape-${i}`] = file; });
  for (const [key, file] of Object.entries(assets)) {
    const svg = encodeURIComponent(themeAsset(id, file));
    tokens.push(`--aad-theme-${key}:url("data:image/svg+xml,${svg}");`);
  }
  rules.push(`html[data-aad-theme="${id}"]{${tokens.join('')}}`);
}

export const themeStyles = rules.join('\n');
