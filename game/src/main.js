// Broomweather game flow: menu, aiming, charging, sliding with sweeping,
// end scoring with the hammer rule, called-shot style points, an AI skip
// that simulates its options, and staged scenes for screenshots.

import { RINK, ICE, MATCH, TEAMS } from "./config.js";
import {
  makeStone, stepPhysics, anyMoving, settleStones, scoreEnd,
  simulateThrow, distToButton, inHouse, speedOf,
} from "./physics.js";
import { chooseShot } from "./ai.js";
import { render, toRink } from "./render.js";
import { initAudio, setRumble, playHit, playRelease, playChime, toggleMute } from "./audio.js";

const canvas = document.getElementById("rink");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const shotScene = params.get("shot");

const state = {
  phase: "menu",            // menu | aim | charging | sliding | endBreak | matchOver
  mode: "ai",               // ai | 2p
  difficulty: "skip",
  stones: [],
  aimStone: null,
  thrownId: null,
  trail: [],
  previewPath: null,
  end: 1,
  endsTotal: MATCH.ends,
  stonesPerEnd: MATCH.stonesPerEnd,
  scores: [0, 0],
  style: [0, 0],
  endScores: [],
  hammer: 1,
  turnTeam: 0,
  thrownCount: [0, 0],
  humanTurn: true,
  aimAngle: 0,
  aimOffset: 0,
  curl: 1,
  calledShot: "draw",
  powerFrac: 0,
  chargeDir: 1,
  banner: "",
  bannerUntil: 0,
  counting: [],
  winner: -1,
  time: 0,
  buttons: [],
  aiTimer: 0,
  breakTimer: 0,
  sweepEnergy: 0,
  lastMouseX: 0,
  keys: new Set(),
  pendingCall: null,
  preThrow: null,
};

function banner(text, seconds = 2.6) {
  state.banner = text;
  state.bannerUntil = state.time + seconds;
}

function stonesLeftInEnd() {
  return state.stonesPerEnd * 2 - state.thrownCount[0] - state.thrownCount[1];
}

function isHuman(team) {
  return state.mode === "2p" || team === 0;
}

function startMatch(mode, difficulty) {
  state.mode = mode;
  state.difficulty = difficulty;
  state.scores = [0, 0];
  state.style = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = 1; // Fjord throws last in the first end; Ember opens.
  startEnd();
  banner(`End 1 — ${TEAMS[0].name} to throw, ${TEAMS[1].name} hold the hammer`, 3.2);
}

function startEnd() {
  state.stones = [];
  state.trail = [];
  state.thrownCount = [0, 0];
  state.counting = [];
  state.turnTeam = 1 - state.hammer;
  beginTurn();
}

function beginTurn() {
  state.thrownId = null;
  state.trail = [];
  state.humanTurn = isHuman(state.turnTeam);
  state.aimStone = makeStone(state.turnTeam, RINK.hackX, RINK.centreY);
  state.aimAngle = 0;
  state.aimOffset = 0;
  state.curl = state.turnTeam === 0 ? 1 : -1;
  state.calledShot = "draw";
  state.powerFrac = 0;
  state.phase = "aim";
  updatePreview();
  if (!state.humanTurn) {
    state.aiTimer = 1.1;
    banner(`${TEAMS[state.turnTeam].name} skip is reading the ice…`, 1.6);
  }
}

function currentPower() {
  return ICE.minPower + state.powerFrac * (ICE.maxPower - ICE.minPower);
}

function updatePreview() {
  if (state.phase !== "aim" && state.phase !== "charging") {
    state.previewPath = null;
    return;
  }
  const power = state.phase === "charging" ? currentPower() : ICE.drawSpeed;
  const sim = simulateThrow(state.stones, state.turnTeam, state.aimAngle + state.aimOffset, power, state.curl, false);
  state.previewPath = sim.path;
}

function snapshotBeforeThrow() {
  return state.stones
    .filter((s) => !s.removed)
    .map((s) => ({ id: s.id, team: s.team, x: s.x, y: s.y, inHouse: inHouse(s) }));
}

function throwStone(angle, power, curl, call) {
  const stone = makeStone(state.turnTeam, RINK.hackX, RINK.centreY);
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.curl = curl;
  stone.moving = true;
  state.preThrow = snapshotBeforeThrow();
  state.pendingCall = call;
  state.stones.push(stone);
  state.thrownId = stone.id;
  state.aimStone = null;
  state.previewPath = null;
  state.trail = [{ x: stone.x, y: stone.y }];
  state.thrownCount[state.turnTeam]++;
  state.phase = "sliding";
  state.sweepEnergy = 0;
  playRelease();
  banner(`${TEAMS[state.turnTeam].name} call ${call}…`, 1.4);
}

function judgeCalledShot(thrown) {
  const call = state.pendingCall;
  if (!call || !thrown) return false;
  const before = state.preThrow ?? [];
  const oppBefore = before.filter((s) => s.team !== thrown.team && s.inHouse);
  if (call === "draw") return !thrown.removed && inHouse(thrown);
  if (call === "guard") {
    return !thrown.removed && !inHouse(thrown) &&
      thrown.x > RINK.hogFarX && thrown.x < RINK.teeX - RINK.rings[0] + 1;
  }
  if (call === "takeout") {
    return oppBefore.some((b) => {
      const now = state.stones.find((s) => s.id === b.id);
      return !now || now.removed || !inHouse(now);
    });
  }
  if (call === "freeze") {
    if (thrown.removed || !inHouse(thrown)) return false;
    return state.stones.some((s) =>
      s.id !== thrown.id && !s.removed && inHouse(s) &&
      Math.hypot(s.x - thrown.x, s.y - thrown.y) <= RINK.stoneR * 2 + 0.45);
  }
  return false;
}

function finishThrow() {
  const thrown = state.stones.find((s) => s.id === state.thrownId);
  settleStones(state.stones, state.thrownId);
  setRumble(0, false);
  const result = scoreEnd(state.stones);
  state.counting = result.counting;

  if (judgeCalledShot(thrown)) {
    state.style[state.turnTeam]++;
    banner(`${TEAMS[state.turnTeam].name} make the ${state.pendingCall}! Style point.`, 2.2);
  } else if (thrown && thrown.removed) {
    banner("Out of play — that one will not count.", 2);
  } else if (result.team !== -1) {
    banner(`${TEAMS[result.team].name} sit ${result.points} in the house.`, 2);
  } else {
    banner("Nothing counting yet.", 1.8);
  }

  if (stonesLeftInEnd() <= 0) {
    finishEnd(result);
    return;
  }
  state.turnTeam = 1 - state.turnTeam;
  state.phase = "endBreak";
  state.breakTimer = 1.15;
}

function finishEnd(result) {
  const scored = [0, 0];
  if (result.team !== -1) {
    scored[result.team] = result.points;
    state.scores[result.team] += result.points;
  }
  state.endScores[state.end - 1] = scored;

  const tied = state.scores[0] === state.scores[1];
  if (state.end >= state.endsTotal && !tied) {
    state.phase = "matchOver";
    state.winner = state.scores[0] > state.scores[1] ? 0 : 1;
    banner("", 0);
    playChime(state.mode === "2p" || state.winner === 0);
    return;
  }
  if (state.end >= state.endsTotal && tied) {
    state.endsTotal++;
    banner("Tied match — an extra end decides it!", 3);
  } else if (result.team === -1) {
    banner(`Blank end. ${TEAMS[state.hammer].name} keep the hammer.`, 2.8);
  } else {
    banner(`${TEAMS[result.team].name} score ${result.points} in end ${state.end}.`, 2.8);
    state.hammer = 1 - result.team;
  }
  state.end++;
  state.phase = "endBreak";
  state.breakTimer = 2.4;
  state.pendingEndStart = true;
}

function aiThrow() {
  const choice = chooseShot(state.stones, state.turnTeam, state.difficulty, {
    hammer: state.hammer,
    stonesLeft: stonesLeftInEnd(),
  });
  state.calledShot = choice.call;
  throwStone(choice.angle, choice.power, choice.curl, choice.call);
}

function update(dt) {
  state.time += dt;
  if (state.banner && state.time > state.bannerUntil) state.banner = "";

  if (state.phase === "aim" && !state.humanTurn) {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) aiThrow();
  }

  if (state.phase === "charging") {
    state.powerFrac += state.chargeDir * dt * 0.85;
    if (state.powerFrac >= 1) {
      state.powerFrac = 1;
      state.chargeDir = -1;
    } else if (state.powerFrac <= 0) {
      state.powerFrac = 0;
      state.chargeDir = 1;
    }
    updatePreview();
  }

  if (state.phase === "sliding") {
    const thrown = state.stones.find((s) => s.id === state.thrownId);
    const humanSweep = state.humanTurn &&
      (state.keys.has("s") || state.keys.has(" ") || state.sweepEnergy > 0.25);
    const aiSweep = !state.humanTurn && thrown && thrown.moving && thrown.x > RINK.hogNearX;
    const sweeping = Boolean(humanSweep || aiSweep);
    state.sweeping = sweeping;
    state.sweepEnergy = Math.max(0, state.sweepEnergy - dt * 2.2);
    const events = stepPhysics(state.stones, dt, sweeping, state.thrownId);
    for (const e of events) if (e.type === "hit") playHit(e.strength);
    if (thrown && thrown.moving) {
      state.trail.push({ x: thrown.x, y: thrown.y });
      if (state.trail.length > 260) state.trail.shift();
      setRumble(speedOf(thrown), sweeping);
    }
    if (!anyMoving(state.stones)) finishThrow();
  }

  if (state.phase === "endBreak") {
    state.breakTimer -= dt;
    if (state.breakTimer <= 0) {
      if (state.pendingEndStart) {
        state.pendingEndStart = false;
        startEnd();
        banner(`End ${state.end} — ${TEAMS[state.hammer].name} hold the hammer`, 2.6);
      } else {
        beginTurn();
      }
    }
  }
}

// ---- Input ---------------------------------------------------------------

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

canvas.addEventListener("pointermove", (event) => {
  const pos = canvasPos(event);
  const dx = Math.abs(pos.x - state.lastMouseX);
  state.lastMouseX = pos.x;
  if (state.phase === "sliding" && state.humanTurn) {
    state.sweepEnergy = Math.min(1.4, state.sweepEnergy + dx / 160);
  }
  if (state.phase === "aim" && state.humanTurn) {
    const target = toRink(pos.x, pos.y);
    if (target.x > RINK.hackX + 4) {
      state.aimAngle = Math.atan2(target.y - RINK.centreY, target.x - RINK.hackX);
      state.aimAngle = Math.max(-0.16, Math.min(0.16, state.aimAngle));
      updatePreview();
    }
  }
});

canvas.addEventListener("pointerdown", (event) => {
  initAudio();
  const pos = canvasPos(event);
  const button = state.buttons.find(
    (b) => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h,
  );
  if (button) {
    handleButton(button.id);
    return;
  }
  if (state.phase === "aim" && state.humanTurn) {
    state.phase = "charging";
    state.powerFrac = 0;
    state.chargeDir = 1;
  }
});

canvas.addEventListener("pointerup", () => {
  if (state.phase === "charging" && state.humanTurn) {
    throwStone(state.aimAngle + state.aimOffset, currentPower(), state.curl, state.calledShot);
  }
});

function handleButton(id) {
  if (id.startsWith("call:")) state.calledShot = id.slice(5);
  else if (id.startsWith("curl:")) {
    state.curl = Number(id.slice(5));
    updatePreview();
  } else if (id === "mode:ai-club") startMatch("ai", "club");
  else if (id === "mode:ai-skip") startMatch("ai", "skip");
  else if (id === "mode:ai-champion") startMatch("ai", "champion");
  else if (id === "mode:2p") startMatch("2p", "skip");
  else if (id === "restart") state.phase = "menu";
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  state.keys.add(key);
  initAudio();
  if (key === "m") banner(toggleMute() ? "Sound off" : "Sound on", 1.2);
  if (state.phase === "aim" && state.humanTurn) {
    if (key === "a") state.curl = -1;
    if (key === "d") state.curl = 1;
    if (key === "w") state.curl = 0;
    if (key === "arrowleft") state.aimOffset -= 0.0016;
    if (key === "arrowright") state.aimOffset += 0.0016;
    if (key === "1") state.calledShot = "draw";
    if (key === "2") state.calledShot = "guard";
    if (key === "3") state.calledShot = "takeout";
    if (key === "4") state.calledShot = "freeze";
    if (key === " " && !event.repeat) {
      state.phase = "charging";
      state.powerFrac = 0;
      state.chargeDir = 1;
      event.preventDefault();
    }
    updatePreview();
  }
});

window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  state.keys.delete(key);
  if (key === " " && state.phase === "charging" && state.humanTurn) {
    throwStone(state.aimAngle + state.aimOffset, currentPower(), state.curl, state.calledShot);
  }
});

// ---- Staged screenshot scenes (?shot=1..4) --------------------------------
// Deterministic mid-game sheets so screenshots show the real game: house,
// both teams' stones, a brush trail, and end/hammer/score in the HUD.

function place(team, x, y, angle = 0.4) {
  const s = makeStone(team, x, y);
  s.angle = angle;
  s.crossedHog = true;
  state.stones.push(s);
  return s;
}

function stageBase() {
  state.mode = "ai";
  state.end = 3;
  state.endsTotal = MATCH.ends;
  state.scores = [3, 2];
  state.style = [2, 1];
  state.endScores = [[3, 0], [0, 2], undefined, undefined];
  state.hammer = 0;
  state.thrownCount = [3, 3];
  state.counting = [];
}

function stageShot(n) {
  stageBase();
  if (n === 1) {
    // Cover: a live end, Ember sitting two, Fjord guarding, brush trail in.
    place(1, 72.5, 13.2, 0.8);
    place(0, 80.5, 16.8, -0.5);
    place(1, 86.5, 12.6, 1.9);
    place(0, 83.1, 14.2, 0.2);
    place(1, 90.5, 17.5, 2.6);
    const thrown = place(0, 69.5, 15.4, 0.1);
    thrown.moving = true;
    thrown.vx = 6;
    thrown.curl = 1;
    state.thrownId = thrown.id;
    state.turnTeam = 0;
    state.humanTurn = true;
    state.phase = "sliding";
    state.sweeping = true;
    state.trail = Array.from({ length: 42 }, (_, i) => ({
      x: 30 + i * 1.12,
      y: 15 + Math.sin(i / 7) * 0.9 + i * 0.012,
    }));
    state.counting = scoreEnd(state.stones).counting;
    banner("End 3 — Ember sit two, hammer in hand", 99);
  } else if (n === 2) {
    // Aiming: trajectory preview bending toward the button.
    place(1, 82.2, 13.4, 1.2);
    place(0, 87.8, 16.9, -0.8);
    place(1, 71.8, 16.4, 0.3);
    state.turnTeam = 0;
    state.humanTurn = true;
    state.thrownCount = [2, 3];
    state.aimStone = makeStone(0, RINK.hackX, RINK.centreY);
    state.aimAngle = -0.012;
    state.curl = 1;
    state.calledShot = "draw";
    state.phase = "aim";
    updatePreview();
    banner("Call the draw — curl brings it home", 99);
  } else if (n === 3) {
    // Sweeping a takeout: brush trail, stones about to meet.
    place(1, 83.4, 15.1, 0.6);
    place(0, 85.9, 17.8, 2.2);
    place(1, 79.6, 11.8, -1.1);
    const thrown = place(0, 78.8, 14.7, 0.05);
    thrown.moving = true;
    thrown.vx = 11;
    thrown.curl = -1;
    state.thrownId = thrown.id;
    state.turnTeam = 0;
    state.humanTurn = true;
    state.phase = "sliding";
    state.sweeping = true;
    state.trail = Array.from({ length: 38 }, (_, i) => ({
      x: 34 + i * 1.2,
      y: 15.4 - i * 0.02 + Math.sin(i / 5) * 0.5,
    }));
    banner("Sweep! The takeout is on its way", 99);
  } else {
    // End scoring: counting stones ringed, scoreboard tells the story.
    place(0, 83.2, 14.3, 0.4);
    place(0, 85.1, 16.2, 1.7);
    place(1, 87.6, 12.9, -0.6);
    place(1, 72.8, 13.6, 2.4);
    place(0, 90.8, 18.1, 0.9);
    state.turnTeam = 0;
    state.humanTurn = true;
    state.thrownCount = [4, 4];
    state.phase = "endBreak";
    state.breakTimer = 999;
    state.counting = scoreEnd(state.stones).counting;
    banner("Ember score two — hammer passes to Fjord", 99);
  }
  state.bannerUntil = Infinity;
}

if (shotScene) {
  stageShot(Math.max(1, Math.min(4, Number(shotScene) || 1)));
} else {
  // A dressed sheet behind the menu.
  stageShot(1);
  state.phase = "menu";
  state.banner = "";
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!shotScene) update(dt);
  else state.time += dt;
  render(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
