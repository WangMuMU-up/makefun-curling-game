// Stone physics: sliding friction, curl from rotation, sweeping, and
// elastic stone-on-stone collisions. Pure functions over plain stone
// objects so the AI can simulate candidate shots with the same code the
// live game runs.

import { RINK, ICE } from "./config.js";

export function makeStone(team, x, y) {
  return {
    team, x, y, vx: 0, vy: 0,
    curl: 0,          // -1, 0 or 1: direction of rotation
    angle: 0,         // handle rotation, for drawing
    moving: false,
    removed: false,
    touchedStone: false,
    crossedHog: false,
    id: Math.random().toString(36).slice(2, 9),
  };
}

export function speedOf(s) {
  return Math.hypot(s.vx, s.vy);
}

export function distToButton(s) {
  return Math.hypot(s.x - RINK.teeX, s.y - RINK.centreY);
}

export function inHouse(s) {
  return distToButton(s) <= RINK.rings[0] + RINK.stoneR;
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

// Advance every stone by dt seconds. `sweeping` is true while the
// sweepers work on the thrown stone. Returns collision events for sound.
export function stepPhysics(stones, dt, sweeping, thrownId) {
  const events = [];
  const sub = 4;
  const h = dt / sub;
  for (let k = 0; k < sub; k++) {
    for (const s of stones) {
      if (s.removed || !s.moving) continue;
      const speed = speedOf(s);
      if (speed <= ICE.stopSpeed) {
        s.vx = 0; s.vy = 0; s.moving = false;
        continue;
      }
      const swept = sweeping && s.id === thrownId;
      const friction = swept ? ICE.sweptFriction : ICE.friction;
      // Curl: lateral acceleration, strongest as the stone slows.
      if (s.curl !== 0) {
        const curlScale = Math.min(1, 9 / Math.max(speed, 3));
        const a = ICE.curlAccel * curlScale * (swept ? ICE.sweptCurlFactor : 1);
        const px = -s.vy / speed;
        const py = s.vx / speed;
        s.vx += px * a * s.curl * h;
        s.vy += py * a * s.curl * h;
      }
      const decel = Math.min(speed, friction * h);
      s.vx -= (s.vx / speed) * decel;
      s.vy -= (s.vy / speed) * decel;
      s.x += s.vx * h;
      s.y += s.vy * h;
      s.angle += s.curl * h * 0.9;
      if (s.x > RINK.hogFarX) s.crossedHog = true;
    }
    // Collisions: equal masses, exchange the normal component.
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const a = stones[i];
        const b = stones[j];
        if (a.removed || b.removed) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = RINK.stoneR * 2;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const overlap = (min - d) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        const van = a.vx * nx + a.vy * ny;
        const vbn = b.vx * nx + b.vy * ny;
        const rel = van - vbn;
        if (rel <= 0) continue;
        const impulse = ((1 + ICE.restitution) / 2) * rel;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.moving = speedOf(a) > ICE.stopSpeed;
        b.moving = speedOf(b) > ICE.stopSpeed;
        if (a.id === thrownId) a.touchedStone = true;
        if (b.id === thrownId) b.touchedStone = true;
        events.push({ type: "hit", strength: rel, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.removed && s.moving);
}

// Apply the sheet rules once everything stops: stones out of the side
// lines or past the back line leave play, and a thrown stone that never
// crossed the far hog line (and touched nothing) is removed.
export function settleStones(stones, thrownId) {
  const removedNow = [];
  for (const s of stones) {
    if (s.removed) continue;
    const outSide = s.y < RINK.top + RINK.stoneR * 0.4 || s.y > RINK.bottom - RINK.stoneR * 0.4;
    const outBack = s.x - RINK.stoneR > RINK.backLineX;
    const shortOfHog = s.id === thrownId && !s.crossedHog && !s.touchedStone && s.x < RINK.hogFarX;
    if (outSide || outBack || shortOfHog) {
      s.removed = true;
      s.moving = false;
      removedNow.push(s);
    }
  }
  return removedNow;
}

// Curling scoring: only the team with the stone closest to the button
// scores, one point per stone closer than the opponent's best.
export function scoreEnd(stones) {
  const live = stones.filter((s) => !s.removed && inHouse(s));
  if (live.length === 0) return { team: -1, points: 0, counting: [] };
  const sorted = [...live].sort((a, b) => distToButton(a) - distToButton(b));
  const best = sorted[0];
  const oppBest = sorted.find((s) => s.team !== best.team);
  const limit = oppBest ? distToButton(oppBest) : Infinity;
  const counting = sorted.filter((s) => s.team === best.team && distToButton(s) < limit);
  return { team: best.team, points: counting.length, counting };
}

// Simulate one throw to rest on a cloned sheet. Used by the AI and by
// the aiming preview, so what the player sees is what physics does.
export function simulateThrow(stones, team, angle, power, curl, sweeping = false) {
  const sim = cloneStones(stones);
  const thrown = makeStone(team, RINK.hackX, RINK.centreY);
  thrown.vx = Math.cos(angle) * power;
  thrown.vy = Math.sin(angle) * power;
  thrown.curl = curl;
  thrown.moving = true;
  sim.push(thrown);
  const path = [{ x: thrown.x, y: thrown.y }];
  let guard = 0;
  while (anyMoving(sim) && guard < 60 * 30) {
    stepPhysics(sim, 1 / 60, sweeping, thrown.id);
    guard++;
    if (guard % 4 === 0) path.push({ x: thrown.x, y: thrown.y });
  }
  settleStones(sim, thrown.id);
  path.push({ x: thrown.x, y: thrown.y });
  return { stones: sim, thrown, path };
}
