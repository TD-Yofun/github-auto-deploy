import type { Config } from '../core/config';
import type { Theme } from '../themes';

type Snow = NonNullable<Theme['snow']>;
const random = (min: number, max: number) => min + Math.random() * (max - min);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let active: ReturnType<typeof createSnow> | undefined;

function crystal(snow: Snow, index: number) {
  // Most flakes are distant. Larger, closer crystals move faster and pass out of focus.
  const depth = Math.random() ** 2;
  const [small, large] = snow.sizePx;
  const [slow, fast] = snow.fallPxPerSecond;
  const size = small + (large - small) * depth;
  const el = document.createElement('i');
  el.style.width = `${size}px`;
  el.style.setProperty('--crystal', `var(--aad-theme-flake-${index % snow.shapes.length})`);
  el.style.opacity = String(depth > 0.8 ? 0.38 : 0.32 + depth * 0.27);
  if (depth > 0.72) el.style.filter = `blur(${(depth - 0.72) * 5}px)`;
  return {
    el, size, depth, x: random(0, innerWidth), y: random(0, innerHeight),
    speed: (slow + depth * (fast - slow)) * random(0.8, 1.2),
    angle: random(0, 360), spin: random(-14, 14), vx: 0,
  };
}

function gust(start: number) {
  return {
    start, duration: random(7, 13),
    strength: random(0.55, 1),
  };
}

function createSnow(snow: Snow, count: number, host: HTMLElement) {
  const layer = document.createElement('div');
  layer.id = 'aad-snowfall';
  layer.setAttribute('aria-hidden', 'true');
  const flakes = Array.from({ length: count }, (_, i) => crystal(snow, i));
  layer.append(...flakes.map(f => f.el));
  host.append(layer);

  let frame = 0;
  let last = performance.now();
  let time = 0;
  let wind = 0;
  let wave = gust(-2);
  function tick(now: number) {
    if (!layer.isConnected) return;
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.05);
    if (dt < 1 / 75) return;
    last = now;
    time += dt;
    const width = innerWidth;
    const height = innerHeight;
    const crossing = Math.min(2, width / 1050);
    if (time > wave.start + wave.duration + crossing + 0.35) wave = gust(time + random(1, 3));

    for (const f of flakes) {
      // The gust travels across the viewport. Integrate velocity so a lull never
      // snaps the snow back to its starting column.
      const distance = (wind > 0 ? f.x : width - f.x) / width;
      const progress = (time - wave.start - distance * crossing - f.depth * 0.35) / wave.duration;
      const pulse = progress > 0 && progress < 1 ? Math.sin(Math.PI * progress) ** 2 : 0;
      // The sign comes only from the selected direction. Gusts vary the speed,
      // while each flake keeps its own size, depth and vertical velocity.
      const target = wind * (0.32 + 0.68 * wave.strength * pulse) * (0.32 + f.depth);
      f.vx += (target - f.vx) * dt * (2 - f.depth);
      f.x += f.vx * dt;
      f.y += f.speed * dt;
      f.angle += f.spin * dt;
      if (f.y > height + f.size) {
        f.y = -f.size;
        f.x = random(0, width);
      }
      if (f.x < -f.size) f.x = width + f.size;
      if (f.x > width + f.size) f.x = -f.size;
      f.el.style.transform = `translate3d(${f.x}px,${f.y}px,0) rotate(${f.angle}deg)`;
    }
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    if (!document.hidden && !reduced.matches) frame = requestAnimationFrame(tick);
  }
  reduced.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  syncMotion();
  return {
    layer, snow, count,
    update(config: Config) {
      const next = snow.windPxPerSecond[config.wind] * (config.windDirection === 'left' ? -1 : 1);
      if (wind * next <= 0 && next !== wind) flakes.forEach(f => { f.vx = 0; });
      wind = next;
      if (layer.dataset.area !== config.snowArea) layer.dataset.area = config.snowArea;
    },
    destroy() {
      cancelAnimationFrame(frame);
      reduced.removeEventListener('change', syncMotion);
      document.removeEventListener('visibilitychange', syncMotion);
      layer.remove();
    },
  };
}

export function applySnow(config: Config | null, snow?: Snow): void {
  const count = config && config.themeMotion && config.snowfall !== 'off' ? snow?.count[config.snowfall] : 0;
  const host = document.getElementById('aad-theme-scene') ?? document.body;
  if (active && (active.layer.parentElement !== host || active.snow !== snow || active.count !== count)) {
    active.destroy();
    active = undefined;
  }
  // Turbo can restore a cached DOM copy without its animation controller.
  if (!active) document.getElementById('aad-snowfall')?.remove();
  if (!snow || !config || !count) return;
  active ??= createSnow(snow, count, host);
  active.update(config);
}
