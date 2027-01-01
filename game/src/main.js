// Broomweather: Aurora Nights — game flow. Quick / Classic / Championship
// matches against three AI skip personalities (or two players), eight
// puzzle challenges with star ratings, five called shots for style
// points, eighteen feats and a lifetime career record, pause / restart,
// a three-step tutorial, generative music, and staged screenshot scenes.
//
// Flow: menu -> aim (call the shot, preview the curl) -> charging (hit
// the sweet spot) -> sliding (sweep!) -> scoring -> next turn or end.

import { RINK, ICE, TEAMS, DIFFICULTY, FORMATS } from "./config.js";
import {
  makeStone, stepPhysics, anyMoving, settleStones, scoreEnd,
  simulateThrow, distToButton, inHouse, speedOf,
} from "./physics.js";
import { chooseShot } from "./ai.js";
import { render, toRink, toPx } from "./render.js";
import {
  initAudio, setRumble, playHit, playRelease, playChime, playClick,
  playFanfare, playFeatJingle, playStar, setMuted, setMusicOn,
} from "./audio.js";
import { CHALLENGES, judgeChallenge } from "./challenges.js";
import {
  loadProgress, saveProgress, checkFeats, syncChallengeCareer,
} from "./feats.js";
import {
  makeEffects, spawnHitSparks, spawnSweepSpray, spawnStyleSparkles,
  spawnConfetti, queueToast, updateEffects,
} from "./effects.js";

const canvas = document.getElementById("rink");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const shotScene = params.get("shot");

const progress = loadProgress();
setMuted(!progress.soundOn);
setMusicOn(progress.musicOn);

const state = {
  phase: "menu",          // menu|challenges|feats|aim|charging|sliding|endBreak|matchOver|challengeOver
  context: "match",       // match | challenge
  mode: "ai",             // ai | 2p
  difficulty: "skip",
  menuFormat: "quick",
  menuOpponent: "skip",
  matchConfig: { format: "quick", opponent: "skip" },
  stones: [],
  aimStone: null,
  thrownId: null,
  trail: [],
  previewPath: null,
  previewInfo: null,
  end: 1,
  endsTotal: 2,
  stonesPerEnd: 4,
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
  sweeping: false,
  sweptThisThrow: false,
  lastMouseX: 0,
  keys: new Set(),
  pendingCall: null,
  preThrow: null,
  pendingEndStart: false,
  paused: false,
  tutorial: false,
  challenge: null,
  progress,
  effects: makeEffects(),
  featsThisMatch: [],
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

// Feat check with celebration: toast, jingle, settlement-screen credit.
function celebrateFeats() {
  const newly = checkFeats(progress);
  for (const feat of newly) {
    queueToast(state.effects, feat.name, feat.blurb);
    state.featsThisMatch.push(feat.name);
  }
  if (newly.length > 0) playFeatJingle();
  return newly;
}

function persist() {
  saveProgress(progress);
  celebrateFeats();
}

// ---- Match flow -------------------------------------------------------------

function startMatch(formatId, opponent) {
  const format = FORMATS[formatId] ?? FORMATS.quick;
  state.matchConfig = { format: formatId, opponent };
  state.context = "match";
  state.challenge = null;
  state.mode = opponent === "2p" ? "2p" : "ai";
  state.difficulty = opponent === "2p" ? "skip" : opponent;
  state.endsTotal = format.ends;
  state.stonesPerEnd = format.stonesPerEnd;
  state.scores = [0, 0];
  state.style = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = 1; // Fjord throws last in the first end; Ember opens.
  state.featsThisMatch = [];
  state.paused = false;
  startEnd();
  const vs = state.mode === "2p" ? "two players, one mouse" : `vs ${DIFFICULTY[state.difficulty].title}`;
  banner(`${format.label} — ${format.ends} ends, ${vs}. Ember to throw.`, 3.4);
  if (!progress.tutorialSeen && state.mode === "ai") state.tutorial = true;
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
  state.humanTurn = state.context === "challenge" ? true : isHuman(state.turnTeam);
  state.aimStone = makeStone(state.turnTeam, RINK.hackX, RINK.centreY);
  state.aimAngle = 0;
  state.aimOffset = 0;
  state.curl = state.turnTeam === 0 ? 1 : -1;
  state.calledShot = "draw";
  state.powerFrac = 0;
  state.sweptThisThrow = false;
  state.phase = "aim";
  updatePreview();
  if (!state.humanTurn) {
    state.aiTimer = 1.15;
    banner(`${DIFFICULTY[state.difficulty].title} is reading the ice…`, 1.7);
  }
}

function currentPower() {
  return ICE.minPower + state.powerFrac * (ICE.maxPower - ICE.minPower);
}

// Simulate the preview throw and label where it comes to rest, so the
// player learns weight and curl from the ring, not from losing ends.
function updatePreview() {
  if (state.phase !== "aim" && state.phase !== "charging") {
    state.previewPath = null;
    state.previewInfo = null;
    return;
  }
  const power = state.phase === "charging" ? currentPower() : ICE.drawSpeed;
  const sim = simulateThrow(state.stones, state.turnTeam, state.aimAngle + state.aimOffset, power, state.curl, false);
  state.previewPath = sim.path;
  const t = sim.thrown;
  let label;
  if (t.removed && t.x > RINK.backLineX) label = "Through the house";
  else if (t.removed) label = "Out of play";
  else if (distToButton(t) <= 1.25) label = "★ Button!";
  else if (inHouse(t)) label = "In the house";
  else if (t.x > RINK.hogFarX && t.x < RINK.teeX - RINK.rings[0] + 1) label = "Guard zone";
  else if (t.x < RINK.hogFarX) label = "Short of the hog line";
  else label = "In play";
  if (t.touchedStone) label = `Contact → ${label.toLowerCase()}`;
  state.previewInfo = { x: t.x, y: t.y, label };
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
  state.previewInfo = null;
  state.trail = [{ x: stone.x, y: stone.y }];
  state.thrownCount[state.turnTeam]++;
  state.phase = "sliding";
  state.sweepEnergy = 0;
  state.sweeping = false;
  if (state.context === "challenge") state.challenge.throwsLeft--;
  if (state.humanTurn && state.turnTeam === 0) {
    progress.career.stones++;
    if (state.context === "match") progress.career.calledTried++;
  }
  playRelease();
  if (state.context === "match") {
    banner(`${TEAMS[state.turnTeam].name} call ${call}…`, 1.4);
  }
}

// Did the thrown stone do what was called? Five shots, five checks.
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
  if (call === "raise") {
    if (!thrown.touchedStone) return false;
    return before.some((b) => {
      if (b.team !== thrown.team || b.inHouse) return false;
      const now = state.stones.find((s) => s.id === b.id);
      return now && !now.removed && inHouse(now);
    });
  }
  return false;
}

// Career bookkeeping for the player's own throws: takeouts, button
// draws, called-shot specialities, sweeping.
function recordPlayerThrow(thrown, madeCall) {
  if (!state.humanTurn || state.turnTeam !== 0) return;
  const career = progress.career;
  const before = state.preThrow ?? [];
  const removedCounters = before.filter((b) => {
    if (b.team === 0 || !b.inHouse) return false;
    const now = state.stones.find((s) => s.id === b.id);
    return !now || now.removed || !inHouse(now);
  }).length;
  career.takeouts += removedCounters;
  if (removedCounters >= 2) career.doubleRemovals++;
  if (thrown && !thrown.removed && inHouse(thrown)) {
    if (distToButton(thrown) <= 1.6) career.buttonDraws++;
    if (distToButton(thrown) <= 0.8) career.deadCentre++;
  }
  if (state.sweptThisThrow) career.sweptThrows++;
  if (madeCall) {
    career.calledMade++;
    if (state.pendingCall === "freeze") career.freezes++;
    if (state.pendingCall === "raise") career.raises++;
    if (state.pendingCall === "guard") career.guards++;
  }
  persist();
}

function finishThrow() {
  const thrown = state.stones.find((s) => s.id === state.thrownId);
  settleStones(state.stones, state.thrownId);
  setRumble(0, false);
  state.sweeping = false;
  const result = scoreEnd(state.stones);
  state.counting = result.counting;

  if (state.context === "challenge") {
    recordPlayerThrow(thrown, false);
    finishChallengeThrow(thrown);
    return;
  }

  const madeCall = judgeCalledShot(thrown);
  recordPlayerThrow(thrown, madeCall);
  if (madeCall) {
    state.style[state.turnTeam]++;
    banner(`★ ${TEAMS[state.turnTeam].name} make the ${state.pendingCall}! Style point.`, 2.3);
    if (thrown && !thrown.removed) spawnStyleSparkles(state.effects, thrown.x, thrown.y);
    playFanfare(false);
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
    // Scoring celebration at the house.
    const house = toPx(RINK.teeX, RINK.centreY);
    spawnConfetti(state.effects, result.points >= 3 ? 130 : 70, house);
    state.effects.shockwaves.push({ x: RINK.teeX, y: RINK.centreY, age: 0, life: 0.6, strength: 1 });
    if (result.team === 0) {
      progress.career.endsWon++;
      if (result.points >= 3) progress.career.bigEnds++;
      progress.career.bestEnd = Math.max(progress.career.bestEnd, result.points);
      playFanfare(result.points >= 3);
      persist();
    }
  }
  state.endScores[state.end - 1] = scored;

  const tied = state.scores[0] === state.scores[1];
  if (state.end >= state.endsTotal && !tied) {
    finishMatch();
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

function finishMatch() {
  state.phase = "matchOver";
  state.winner = state.scores[0] > state.scores[1] ? 0 : 1;
  banner("", 0);
  const playerWon = state.mode !== "2p" && state.winner === 0;
  if (state.mode !== "2p") {
    progress.career.matches++;
    if (playerWon) {
      progress.career.wins++;
      if (state.difficulty === "champion") progress.career.championWins++;
    }
    persist();
  }
  playChime(state.mode === "2p" || playerWon);
  if (playerWon || state.mode === "2p") {
    spawnConfetti(state.effects, 180, toPx(RINK.teeX, RINK.centreY));
    spawnConfetti(state.effects, 90, null);
  }
}

function aiThrow() {
  const choice = chooseShot(state.stones, state.turnTeam, state.difficulty, {
    hammer: state.hammer,
    stonesLeft: stonesLeftInEnd(),
  });
  state.calledShot = choice.call;
  throwStone(choice.angle, choice.power, choice.curl, choice.call);
}

// ---- Challenges ---------------------------------------------------------------

function startChallenge(index) {
  const def = CHALLENGES[index];
  if (!def) return;
  state.context = "challenge";
  state.mode = "ai";
  state.challenge = {
    index,
    def,
    throwsLeft: def.throws,
    result: null,
  };
  state.stones = def.setup.map((entry) => {
    const s = makeStone(entry.team, entry.x, entry.y);
    s.angle = (entry.x * 7 + entry.y * 3) % 6.28;
    s.crossedHog = true;
    if (entry.target) s.challengeTarget = true;
    return s;
  });
  state.scores = [0, 0];
  state.style = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.endsTotal = 1;
  state.thrownCount = [0, 0];
  state.counting = scoreEnd(state.stones).counting;
  state.turnTeam = 0;
  state.hammer = 0;
  state.featsThisMatch = [];
  state.paused = false;
  banner(`${def.name} — ${def.goal}`, 3);
  beginTurn();
}

function finishChallengeThrow(thrown) {
  const ch = state.challenge;
  const throwsUsed = ch.def.throws - ch.throwsLeft;
  const result = judgeChallenge(ch.def, state.stones, thrown, throwsUsed);
  if (result.success || ch.throwsLeft <= 0) {
    ch.result = result;
    state.phase = "challengeOver";
    banner("", 0);
    if (result.success) {
      const best = progress.challengeStars[ch.def.id] ?? 0;
      if (result.stars > best) progress.challengeStars[ch.def.id] = result.stars;
      syncChallengeCareer(progress);
      spawnConfetti(state.effects, 110, toPx(RINK.teeX, RINK.centreY));
      playStar(result.stars);
      persist();
    } else {
      playChime(false);
    }
    return;
  }
  banner(`${result.message} ${ch.throwsLeft} stone${ch.throwsLeft > 1 ? "s" : ""} left.`, 2.6);
  state.phase = "endBreak";
  state.breakTimer = 1.3;
}

// ---- Update ---------------------------------------------------------------------

function update(dt) {
  state.time += dt;
  if (state.paused) return;
  updateEffects(state.effects, dt);
  if (state.banner && state.time > state.bannerUntil) state.banner = "";

  if (state.phase === "aim" && !state.humanTurn && !state.tutorial) {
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
      (state.keys.has("s") || state.sweepEnergy > 0.25);
    // The AI sweepers only work when the stone is dying short of the
    // house — sweeping a full-weight stone would carry it through.
    const aiSweep = !state.humanTurn && thrown && thrown.moving &&
      thrown.x > RINK.hogFarX - 8 && thrown.x < RINK.teeX - 4 && speedOf(thrown) < 5.5;
    const sweeping = Boolean(humanSweep || aiSweep);
    state.sweeping = sweeping;
    if (sweeping && state.humanTurn) state.sweptThisThrow = true;
    state.sweepEnergy = Math.max(0, state.sweepEnergy - dt * 2.2);
    const events = stepPhysics(state.stones, dt, sweeping, state.thrownId);
    for (const e of events) {
      if (e.type === "hit") {
        playHit(e.strength);
        spawnHitSparks(state.effects, e.x, e.y, e.strength);
      }
    }
    if (thrown && thrown.moving) {
      state.trail.push({ x: thrown.x, y: thrown.y });
      if (state.trail.length > 260) state.trail.shift();
      setRumble(speedOf(thrown), sweeping);
      if (sweeping) spawnSweepSpray(state.effects, thrown.x + 1.6, thrown.y, TEAMS[thrown.team].handle);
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

// ---- Input ------------------------------------------------------------------------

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
  if (state.phase === "sliding" && state.humanTurn && !state.paused) {
    state.sweepEnergy = Math.min(1.4, state.sweepEnergy + dx / 150);
  }
  if (state.phase === "aim" && state.humanTurn && !state.paused && !state.tutorial) {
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
    playClick();
    handleButton(button.id);
    return;
  }
  if (state.phase === "aim" && state.humanTurn && !state.paused && !state.tutorial) {
    state.phase = "charging";
    state.powerFrac = 0;
    state.chargeDir = 1;
    updatePreview();
  }
});

canvas.addEventListener("pointerup", () => {
  if (state.phase === "charging" && state.humanTurn && !state.paused) {
    throwStone(state.aimAngle + state.aimOffset, currentPower(), state.curl, state.calledShot);
  }
});

function goMenu() {
  state.context = "match";
  state.challenge = null;
  state.paused = false;
  state.tutorial = false;
  stageMenuBackdrop();
  state.phase = "menu";
  state.banner = "";
}

function toggleSound() {
  progress.soundOn = !progress.soundOn;
  setMuted(!progress.soundOn);
  saveProgress(progress);
  banner(progress.soundOn ? "Sound on" : "Sound off", 1.2);
}

function toggleMusicPref() {
  progress.musicOn = !progress.musicOn;
  setMusicOn(progress.musicOn);
  saveProgress(progress);
  banner(progress.musicOn ? "Aurora music on" : "Music off", 1.2);
}

function handleButton(id) {
  if (id.startsWith("call:")) state.calledShot = id.slice(5);
  else if (id.startsWith("curl:")) {
    state.curl = Number(id.slice(5));
    updatePreview();
  } else if (id.startsWith("format:")) state.menuFormat = id.slice(7);
  else if (id.startsWith("opponent:")) state.menuOpponent = id.slice(9);
  else if (id === "start") startMatch(state.menuFormat, state.menuOpponent);
  else if (id === "rematch") startMatch(state.matchConfig.format, state.matchConfig.opponent);
  else if (id === "goto:menu" || id === "menu") goMenu();
  else if (id === "goto:challenges") { state.phase = "challenges"; state.paused = false; }
  else if (id === "goto:feats") { state.phase = "feats"; state.paused = false; }
  else if (id === "goto:help") state.tutorial = true;
  else if (id === "tutorial:done") {
    state.tutorial = false;
    progress.tutorialSeen = true;
    saveProgress(progress);
  } else if (id.startsWith("challenge:") && /^\d+$/.test(id.slice(10))) {
    startChallenge(Number(id.slice(10)));
  } else if (id === "challenge:retry") startChallenge(state.challenge.index);
  else if (id === "challenge:next") startChallenge(state.challenge.index + 1);
  else if (id === "challenge:list") { state.phase = "challenges"; state.context = "match"; }
  else if (id === "pause") state.paused = !state.paused;
  else if (id === "resume") state.paused = false;
  else if (id === "restart") {
    state.paused = false;
    if (state.context === "challenge" && state.challenge) startChallenge(state.challenge.index);
    else startMatch(state.matchConfig.format, state.matchConfig.opponent);
  } else if (id === "sound") toggleSound();
  else if (id === "music") toggleMusicPref();
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  state.keys.add(key);
  initAudio();
  if (key === "m") toggleSound();
  if (key === "n") toggleMusicPref();
  if ((key === "p" || key === "escape") && ["aim", "charging", "sliding", "endBreak"].includes(state.phase)) {
    state.paused = !state.paused;
  }
  if (key === "r" && ["aim", "sliding", "endBreak", "matchOver"].includes(state.phase) && !state.tutorial) {
    handleButton("restart");
  }
  if (key === "enter" && state.phase === "menu") startMatch(state.menuFormat, state.menuOpponent);
  if (state.tutorial && (key === "enter" || key === " ")) {
    handleButton("tutorial:done");
    event.preventDefault();
    return;
  }
  if (state.phase === "aim" && state.humanTurn && !state.paused && !state.tutorial) {
    if (key === "a") state.curl = -1;
    if (key === "d") state.curl = 1;
    if (key === "w") state.curl = 0;
    if (key === "arrowleft") state.aimOffset -= 0.0016;
    if (key === "arrowright") state.aimOffset += 0.0016;
    const calls = ["draw", "guard", "takeout", "freeze", "raise"];
    if (["1", "2", "3", "4", "5"].includes(key)) state.calledShot = calls[Number(key) - 1];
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
  if (key === " " && state.phase === "charging" && state.humanTurn && !state.paused) {
    throwStone(state.aimAngle + state.aimOffset, currentPower(), state.curl, state.calledShot);
  }
});

// ---- Staged scenes: menu backdrop and screenshots (?shot=1..4) ---------------------
// Deterministic dressed sheets so screenshots show the real game at its
// best: a crowded house, brush trails, particles, HUD score and hammer.

function place(team, x, y, angle = 0.4) {
  const s = makeStone(team, x, y);
  s.angle = angle;
  s.crossedHog = true;
  state.stones.push(s);
  return s;
}

function stageBase() {
  state.context = "match";
  state.mode = "ai";
  state.difficulty = "skip";
  state.end = 3;
  state.endsTotal = 4;
  state.stonesPerEnd = 4;
  state.scores = [3, 2];
  state.style = [3, 1];
  state.endScores = [[2, 0], [1, 2], undefined, undefined];
  state.hammer = 0;
  state.thrownCount = [3, 3];
  state.counting = [];
  state.challenge = null;
}

function stageMenuBackdrop() {
  stageBase();
  state.stones = [];
  place(1, 72.5, 12.6, 0.8);
  place(0, 80.2, 17.4, -0.5);
  place(1, 86.8, 12.2, 1.9);
  place(0, 83.1, 14.1, 0.2);
  place(0, 85.6, 16.6, 2.4);
  place(1, 90.4, 17.8, 2.6);
  place(1, 79.4, 11.2, -1.2);
  state.trail = Array.from({ length: 40 }, (_, i) => ({
    x: 34 + i * 1.18,
    y: 15.6 + Math.sin(i / 6.5) * 1.1 - i * 0.03,
  }));
  state.counting = scoreEnd(state.stones).counting;
}

function stageShot(n) {
  stageBase();
  state.stones = [];
  if (n === 1) {
    // Cover: a crowded house, Ember's takeout arriving with sweepers,
    // brush trail, collision sparks and a shockwave already blooming.
    place(1, 71.8, 11.8, 0.8);
    place(0, 80.6, 18.9, -0.5);
    place(1, 86.9, 12.1, 1.9);
    place(0, 83.0, 14.0, 0.2);
    place(0, 85.7, 16.8, 2.4);
    place(1, 90.6, 17.9, 2.6);
    place(1, 81.6, 9.4, -1.1);
    const thrown = place(0, 74.6, 15.1, 0.1);
    thrown.moving = true;
    thrown.vx = 8;
    thrown.curl = 1;
    state.thrownId = thrown.id;
    state.turnTeam = 0;
    state.humanTurn = true;
    state.phase = "sliding";
    state.sweeping = true;
    state.trail = Array.from({ length: 44 }, (_, i) => ({
      x: 30 + i * 1.03,
      y: 15.9 + Math.sin(i / 7) * 0.95 - i * 0.018,
    }));
    state.counting = scoreEnd(state.stones).counting;
    spawnHitSparks(state.effects, 79.6, 14.6, 7);
    spawnSweepSpray(state.effects, 76.2, 15.1, TEAMS[0].handle);
    for (const p of state.effects.particles) p.age = p.life * 0.35;
    for (const w of state.effects.shockwaves) w.age = w.life * 0.4;
    banner("End 3 — Ember sit two, hammer in hand, takeout on its way!", 99);
  } else if (n === 2) {
    // Aiming: curl preview, predicted landing ring, sweet-spot weight bar.
    place(1, 82.2, 13.2, 1.2);
    place(0, 87.9, 17.1, -0.8);
    place(1, 71.6, 16.6, 0.3);
    place(0, 80.4, 18.6, 2.1);
    state.turnTeam = 0;
    state.humanTurn = true;
    state.thrownCount = [2, 3];
    state.aimStone = makeStone(0, RINK.hackX, RINK.centreY);
    state.aimAngle = -0.014;
    state.curl = 1;
    state.calledShot = "draw";
    state.phase = "charging";
    state.powerFrac = 0.52;
    updatePreview();
    state.counting = scoreEnd(state.stones).counting;
    banner("Call the draw — release in the sweet spot", 99);
  } else if (n === 3) {
    // Puzzle challenges with real progress on show.
    stageMenuBackdrop();
    progress.challengeStars = { button: 3, corner: 2, takeout: 3, thread: 1 };
    syncChallengeCareer(progress);
    state.phase = "challenges";
    state.banner = "";
  } else {
    // Settlement: Ember take the match, confetti over the house.
    place(0, 83.1, 14.2, 0.4);
    place(0, 85.2, 16.3, 1.7);
    place(1, 87.7, 12.8, -0.6);
    place(1, 72.6, 13.4, 2.4);
    place(0, 90.9, 18.2, 0.9);
    place(1, 79.9, 18.9, -2.0);
    state.scores = [6, 3];
    state.style = [5, 2];
    state.endScores = [[2, 0], [1, 2], [0, 1], [3, 0]];
    state.end = 4;
    state.winner = 0;
    state.turnTeam = 0;
    state.humanTurn = true;
    state.thrownCount = [4, 4];
    state.phase = "matchOver";
    state.counting = scoreEnd(state.stones).counting;
    state.featsThisMatch = ["Big End", "Style Merchant"];
    spawnConfetti(state.effects, 190, toPx(RINK.teeX, RINK.centreY));
    spawnConfetti(state.effects, 130, null);
    for (const c of state.effects.confetti) {
      c.age = 0.5 + Math.random() * 0.7;
      c.y += 60 + Math.random() * 200;
      c.x += (Math.random() - 0.5) * 460;
    }
    state.banner = "";
  }
  state.bannerUntil = Infinity;
}

if (shotScene) {
  stageShot(Math.max(1, Math.min(4, Number(shotScene) || 1)));
} else {
  stageMenuBackdrop();
  state.phase = "menu";
  state.banner = "";
}

// Small public handle for testing and tinkering in the console.
window.Broomweather = { state, startMatch, startChallenge, throwStone, handleButton, update };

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
