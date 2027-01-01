// Juice: collision sparks and shockwaves, sweep spray, scoring confetti
// and falling snow. Particles live in rink units for sheet effects and
// in pixels for confetti/snow; the renderer draws both layers. All of it
// is cosmetic — physics never reads it — but it is what makes a takeout
// feel like a takeout.

const MAX_PARTICLES = 420;

export function makeEffects() {
  return { particles: [], shockwaves: [], confetti: [], toasts: [] };
}

function push(effects, particle) {
  if (effects.particles.length < MAX_PARTICLES) effects.particles.push(particle);
}

// Granite chips and ice dust bursting from a stone-on-stone hit.
export function spawnHitSparks(effects, x, y, strength) {
  const count = Math.min(26, 6 + Math.round(strength * 3));
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.5 + Math.random() * (2 + strength * 0.55);
    push(effects, {
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.45 + Math.random() * 0.4,
      age: 0,
      size: 0.10 + Math.random() * 0.16,
      colour: Math.random() < 0.35 ? "#ffd65a" : "#eaf6fb",
    });
  }
  effects.shockwaves.push({ x, y, age: 0, life: 0.42, strength: Math.min(1, strength / 9) });
}

// A rooster-tail of ice spray while the sweepers work.
export function spawnSweepSpray(effects, x, y, teamColour) {
  for (let i = 0; i < 3; i++) {
    push(effects, {
      x: x + (Math.random() - 0.5) * 1.6,
      y: y + (Math.random() - 0.5) * 2.6,
      vx: -1.2 - Math.random() * 1.6,
      vy: (Math.random() - 0.5) * 2.4,
      life: 0.4 + Math.random() * 0.3,
      age: 0,
      size: 0.09 + Math.random() * 0.13,
      colour: Math.random() < 0.25 ? teamColour : "#ffffff",
    });
  }
}

// Sparkles rising off a stone that just made its called shot.
export function spawnStyleSparkles(effects, x, y) {
  for (let i = 0; i < 22; i++) {
    const angle = Math.random() * Math.PI * 2;
    push(effects, {
      x: x + Math.cos(angle) * 0.8,
      y: y + Math.sin(angle) * 0.8,
      vx: Math.cos(angle) * 0.7,
      vy: Math.sin(angle) * 0.7 - 0.9,
      life: 0.7 + Math.random() * 0.5,
      age: 0,
      size: 0.12 + Math.random() * 0.15,
      colour: Math.random() < 0.6 ? "#ffd65a" : "#7fe7c4",
    });
  }
}

const CONFETTI_COLOURS = ["#e8482f", "#f2c230", "#35c4e8", "#7fe7c4", "#c792ff", "#ffffff"];

// Pixel-space confetti for end wins and match celebrations. `origin` is
// a pixel point (usually the house); without one it rains from the top.
export function spawnConfetti(effects, count = 90, origin = null) {
  for (let i = 0; i < count; i++) {
    const fromHouse = origin && Math.random() < 0.75;
    effects.confetti.push({
      x: fromHouse ? origin.x + (Math.random() - 0.5) * 60 : Math.random() * 1280,
      y: fromHouse ? origin.y : -20 - Math.random() * 160,
      vx: (Math.random() - 0.5) * (fromHouse ? 340 : 60),
      vy: fromHouse ? -260 - Math.random() * 220 : 60 + Math.random() * 90,
      w: 5 + Math.random() * 6,
      h: 8 + Math.random() * 7,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 9,
      colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
      age: 0,
      life: 2.4 + Math.random() * 1.4,
    });
  }
  if (effects.confetti.length > 360) {
    effects.confetti.splice(0, effects.confetti.length - 360);
  }
}

// A feat-unlock toast sliding in under the HUD.
export function queueToast(effects, title, blurb) {
  effects.toasts.push({ title, blurb, age: 0, life: 3.6 });
}

export function updateEffects(effects, dt) {
  for (const p of effects.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - dt * 2.6;
    p.vy *= 1 - dt * 2.6;
  }
  effects.particles = effects.particles.filter((p) => p.age < p.life);

  for (const w of effects.shockwaves) w.age += dt;
  effects.shockwaves = effects.shockwaves.filter((w) => w.age < w.life);

  for (const c of effects.confetti) {
    c.age += dt;
    c.vy += 520 * dt;               // gravity, then flutter
    c.vy = Math.min(c.vy, 190);
    c.x += (c.vx + Math.sin(c.age * 6 + c.rot) * 36) * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
  }
  effects.confetti = effects.confetti.filter((c) => c.age < c.life && c.y < 760);

  for (const t of effects.toasts) t.age += dt;
  effects.toasts = effects.toasts.filter((t) => t.age < t.life);
}
