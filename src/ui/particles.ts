import type { ThemeSettings } from '../core/config';
import type { Theme } from '../themes';

type Particles = NonNullable<Theme['particles']>;
const sizeScale = { small: 2 / 3, medium: 1, large: 4 / 3 };
const random = (min: number, max: number) => min + Math.random() * (max - min);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let active: ReturnType<typeof createParticles> | undefined;

function shape(particles: Particles, index: number) {
  // Most items are distant. Larger, closer shapes move faster and pass out of focus.
  const depth = Math.random() ** 2;
  const [slow, fast] = particles.fallPxPerSecond;
  const el = document.createElement('i');
  el.style.setProperty('--shape', `var(--aad-theme-shape-${index % particles.shapes.length})`);
  el.style.opacity = String(depth > 0.8 ? 0.38 : 0.32 + depth * 0.27);
  if (depth > 0.72) el.style.filter = `blur(${(depth - 0.72) * 5}px)`;
  return {
    el, size: 0, depth, x: random(0, innerWidth), y: random(0, innerHeight),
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

function createParticles(particles: Particles, count: number, host: HTMLElement) {
  const layer = document.createElement('div');
  layer.id = 'aad-particles';
  layer.setAttribute('aria-hidden', 'true');
  const items = Array.from({ length: count }, (_, i) => shape(particles, i));
  layer.append(...items.map(f => f.el));
  host.append(layer);

  let frame = 0;
  let last = performance.now();
  let time = 0;
  let wind = 0;
  let scale = 0;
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

    for (const f of items) {
      // The gust travels across the viewport. Integrate velocity so a lull never
      // snaps particles back to their starting columns.
      const distance = (wind > 0 ? f.x : width - f.x) / width;
      const progress = (time - wave.start - distance * crossing - f.depth * 0.35) / wave.duration;
      const pulse = progress > 0 && progress < 1 ? Math.sin(Math.PI * progress) ** 2 : 0;
      // The sign comes only from the selected direction. Gusts vary the speed,
      // while each particle keeps its own size, depth and vertical velocity.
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
    layer, particles, count,
    update(config: ThemeSettings) {
      // Resize in place to keep the same depth, position and trajectory.
      if (scale !== sizeScale[config.size]) {
        scale = sizeScale[config.size];
        const [small, large] = particles.sizePx;
        for (const f of items) {
          f.size = (small + (large - small) * f.depth) * scale;
          f.el.style.width = `${f.size}px`;
        }
      }
      const next = particles.windPxPerSecond[config.wind] * (config.windDirection === 'left' ? -1 : 1);
      if (wind * next <= 0 && next !== wind) items.forEach(f => { f.vx = 0; });
      wind = next;
      if (layer.dataset.area !== config.area) layer.dataset.area = config.area;
    },
    destroy() {
      cancelAnimationFrame(frame);
      reduced.removeEventListener('change', syncMotion);
      document.removeEventListener('visibilitychange', syncMotion);
      layer.remove();
    },
  };
}

export function applyParticles(config: ThemeSettings | null, particles?: Particles): void {
  const count = config && config.motion && config.density !== 'off' ? particles?.count[config.density] : 0;
  const host = document.getElementById('aad-theme-scene') ?? document.body;
  if (active && (active.layer.parentElement !== host || active.particles !== particles || active.count !== count)) {
    active.destroy();
    active = undefined;
  }
  // Turbo can restore a cached DOM copy without its animation controller.
  if (!active) document.getElementById('aad-particles')?.remove();
  if (!particles || !config || !count) return;
  active ??= createParticles(particles, count, host);
  active.update(config);
}
