// The opposing skip. It reads the sheet the way a curler does — who is
// counting, where the guards sit, whether it holds the hammer — then
// simulates candidate draws, guards, takeouts, freezes and raises with
// the real physics and throws the one with the best expected end. Each
// difficulty is also a personality: Pippa (Club) over-guards, Soren
// (Skip) draws to the button, Vera (Champion) hunts takeouts, and the
// personality weights below bend the same evaluation three ways.

import { RINK, ICE, DIFFICULTY } from "./config.js";
import { simulateThrow, scoreEnd, distToButton, inHouse } from "./physics.js";

function gauss() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Value of a resting sheet for `team`: points counting now, shot stone,
// guards protecting counters, and stones buried where they are hard to
// remove. Negative when the opponent holds the same.
export function evaluateSheet(stones, team) {
  const live = stones.filter((s) => !s.removed);
  const result = scoreEnd(live);
  let value = 0;
  if (result.team === team) value += result.points * 3.2;
  else if (result.team !== -1) value -= result.points * 3.2;

  for (const s of live) {
    const d = distToButton(s);
    const sign = s.team === team ? 1 : -1;
    if (inHouse(s)) {
      value += sign * Math.max(0, 1.6 - d * 0.22);          // proximity to the button
      if (s.x < RINK.teeX) value += sign * 0.25;            // front of house is safer
    } else if (s.x > RINK.hogFarX && s.x < RINK.teeX - RINK.rings[0]) {
      // A guard: worth more when it sits on the centre line in front of
      // a counting stone of the same team.
      const guardsCounter = live.some(
        (o) => o.team === s.team && inHouse(o) && Math.abs(o.y - s.y) < 2.4 && o.x > s.x,
      );
      value += sign * (guardsCounter ? 0.85 : 0.3);
    }
  }
  // Shot stone bonus: holding shot with stones still to come is leverage.
  const inHouseStones = live.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  if (inHouseStones.length > 0) {
    value += inHouseStones[0].team === team ? 0.9 : -0.9;
  }
  return value;
}

function angleTo(x, y) {
  return Math.atan2(y - RINK.centreY, x - RINK.hackX);
}

// Candidate targets a skip would call: button draw, corner guard,
// centre guard, takeout on the shot stone, freeze onto a counter.
function candidateShots(stones, team) {
  const shots = [];
  const opp = stones.filter((s) => !s.removed && s.team !== team);
  const own = stones.filter((s) => !s.removed && s.team === team);
  const shotStone = opp.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b))[0];
  // A raisable own guard sitting on the centre line in front of the house.
  const raisable = own
    .filter((s) => !inHouse(s) && s.x > RINK.hogFarX && s.x < RINK.teeX - 3 && Math.abs(s.y - RINK.centreY) < 3)
    .sort((a, b) => b.x - a.x)[0];
  const drawPower = ICE.drawSpeed;
  for (const curl of [-1, 1]) {
    shots.push({ kind: "draw", angle: angleTo(RINK.teeX, RINK.centreY) - curl * 0.010, power: drawPower, curl });
    shots.push({ kind: "draw", angle: angleTo(RINK.teeX - 2.5, RINK.centreY + curl * 2.2) - curl * 0.008, power: drawPower * 0.97, curl });
    shots.push({ kind: "guard", angle: angleTo(RINK.teeX - 11, RINK.centreY) - curl * 0.008, power: drawPower * 0.9, curl });
    shots.push({ kind: "guard", angle: angleTo(RINK.teeX - 10, RINK.centreY + curl * 3.4) - curl * 0.008, power: drawPower * 0.92, curl });
    if (shotStone) {
      shots.push({ kind: "takeout", angle: angleTo(shotStone.x, shotStone.y) - curl * 0.005, power: drawPower * 1.28, curl });
      shots.push({ kind: "takeout", angle: angleTo(shotStone.x, shotStone.y) - curl * 0.005, power: drawPower * 1.45, curl });
      shots.push({ kind: "freeze", angle: angleTo(shotStone.x - 1.6, shotStone.y) - curl * 0.008, power: drawPower * 0.99, curl });
    }
    if (raisable) {
      shots.push({ kind: "raise", angle: angleTo(raisable.x, raisable.y) - curl * 0.005, power: drawPower * 1.12, curl });
    }
  }
  return shots;
}

// Choose a throw. `context` carries hammer and stones remaining so the
// skip plays more patiently with the hammer and more aggressively
// without it.
export function chooseShot(stones, team, difficultyKey, context) {
  const diff = DIFFICULTY[difficultyKey] ?? DIFFICULTY.skip;
  const base = candidateShots(stones, team);
  let best = null;
  const tries = Math.max(base.length, diff.candidates);
  for (let i = 0; i < tries; i++) {
    const seed = base[i % base.length];
    const spread = i < base.length ? 0 : 1;
    const angle = seed.angle + gauss() * 0.012 * spread;
    const power = seed.power * (1 + gauss() * 0.03 * spread);
    const sim = simulateThrow(stones, team, angle, power, seed.curl, false);
    let value = evaluateSheet(sim.stones, team);
    // With the hammer, protect a blank end rather than giving up a steal.
    if (context.hammer === team && context.stonesLeft <= 2) {
      const result = scoreEnd(sim.stones);
      if (result.team !== -1 && result.team !== team) value -= 1.4;
    }
    // Without the hammer, a guard early is worth extra.
    if (context.hammer !== team && context.stonesLeft >= 6 && seed.kind === "guard") value += 0.35;
    // Personality: aggression rewards removing opposing counters,
    // guardBias and drawBias tilt the skip's favourite shot shapes.
    const oppCountersBefore = stones.filter((s) => !s.removed && s.team !== team && inHouse(s)).length;
    const oppCountersAfter = sim.stones.filter((s) => !s.removed && s.team !== team && inHouse(s)).length;
    value += diff.aggression * Math.max(0, oppCountersBefore - oppCountersAfter) * 0.8;
    if (seed.kind === "guard") value += diff.guardBias * 0.35;
    if (seed.kind === "draw") value += diff.drawBias * 0.3;
    if (seed.kind === "takeout") value += diff.aggression * 0.3;
    if (!best || value > best.value) {
      best = { ...seed, angle, power, value };
    }
  }
  // Human error, scaled by difficulty.
  best.angle += gauss() * diff.aimNoise;
  best.power *= 1 + gauss() * diff.powerNoise;
  best.call = best.kind;
  return best;
}
