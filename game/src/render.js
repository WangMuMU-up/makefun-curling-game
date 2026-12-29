// Canvas rendering: the sheet from above, painted house, granite stones,
// brush trails, sweepers, and the scoreboard HUD. Everything is drawn
// with paths and gradients — no image assets, so the game runs offline.

import { VIEW, RINK, TEAMS, CALLED_SHOTS } from "./config.js";
import { distToButton } from "./physics.js";

const SCALE = 11.4;
const ORIGIN_X = 46;
const ORIGIN_Y = 150;

export function toPx(x, y) {
  return { x: ORIGIN_X + x * SCALE, y: ORIGIN_Y + (y + 2) * SCALE };
}

export function toRink(px, py) {
  return { x: (px - ORIGIN_X) / SCALE, y: (py - ORIGIN_Y) / SCALE - 2 };
}

// Deterministic pebble texture so every frame (and screenshot) matches.
const PEBBLES = (() => {
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  return Array.from({ length: 900 }, () => ({
    x: rand() * 104,
    y: rand() * 34 - 2,
    r: 0.5 + rand() * 1.3,
    a: 0.04 + rand() * 0.1,
  }));
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSheet(ctx) {
  // Surround: dark hall floor and wooden boards.
  ctx.fillStyle = "#12242f";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const tl = toPx(0, -2.6);
  const br = toPx(104, 32.6);
  ctx.fillStyle = "#5a4030";
  roundRect(ctx, tl.x - 14, tl.y - 14, br.x - tl.x + 28, br.y - tl.y + 28, 18);
  ctx.fill();
  ctx.fillStyle = "#6e4f39";
  roundRect(ctx, tl.x - 8, tl.y - 8, br.x - tl.x + 16, br.y - tl.y + 16, 14);
  ctx.fill();

  // Ice.
  const ice = ctx.createLinearGradient(tl.x, tl.y, br.x, br.y);
  ice.addColorStop(0, "#dceef5");
  ice.addColorStop(0.55, "#cfe6f0");
  ice.addColorStop(1, "#e6f2f7");
  ctx.fillStyle = ice;
  roundRect(ctx, tl.x, tl.y, br.x - tl.x, br.y - tl.y, 10);
  ctx.fill();

  ctx.save();
  roundRect(ctx, tl.x, tl.y, br.x - tl.x, br.y - tl.y, 10);
  ctx.clip();
  for (const p of PEBBLES) {
    const q = toPx(p.x, p.y);
    ctx.fillStyle = `rgba(255,255,255,${p.a})`;
    ctx.beginPath();
    ctx.arc(q.x, q.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Skate-scuff arcs near the house.
  ctx.strokeStyle = "rgba(140,175,195,0.18)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const c = toPx(RINK.teeX, RINK.centreY);
    ctx.beginPath();
    ctx.arc(c.x, c.y, (RINK.rings[0] + 1.2 + i * 0.9) * SCALE, Math.PI * 0.7, Math.PI * 1.45);
    ctx.stroke();
  }

  // House rings, painted under the ice.
  const centre = toPx(RINK.teeX, RINK.centreY);
  const ringColours = ["#2c5f9e", "#f4f8fa", "#c23b2e", "#f4f8fa"];
  RINK.rings.forEach((r, i) => {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, r * SCALE, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#20303c";
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 3, 0, Math.PI * 2);
  ctx.fill();

  // Lines: centre, tee, hog lines, back line.
  const line = (x1, y1, x2, y2, colour, width) => {
    const a = toPx(x1, y1);
    const b = toPx(x2, y2);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };
  line(2, RINK.centreY, 102, RINK.centreY, "rgba(70,110,140,0.5)", 2);
  line(RINK.teeX, -1, RINK.teeX, 31, "rgba(70,110,140,0.45)", 2);
  line(RINK.hogNearX, -1, RINK.hogNearX, 31, "rgba(194,59,46,0.75)", 5);
  line(RINK.hogFarX, -1, RINK.hogFarX, 31, "rgba(194,59,46,0.75)", 5);
  line(RINK.backLineX, -1, RINK.backLineX, 31, "rgba(70,110,140,0.6)", 3);
  line(2, 0, 102, 0, "rgba(70,110,140,0.55)", 3);
  line(2, 30, 102, 30, "rgba(70,110,140,0.55)", 3);

  // The hack: two rubber footholds.
  const hack = toPx(RINK.hackX, RINK.centreY);
  ctx.fillStyle = "#33424e";
  roundRect(ctx, hack.x - 16, hack.y - 26, 10, 20, 3);
  ctx.fill();
  roundRect(ctx, hack.x - 16, hack.y + 6, 10, 20, 3);
  ctx.fill();
  ctx.restore();
}

function drawBrushTrail(ctx, trail) {
  if (!trail || trail.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 1; i < trail.length; i++) {
    const a = toPx(trail[i - 1].x, trail[i - 1].y);
    const b = toPx(trail[i].x, trail[i].y);
    const fade = i / trail.length;
    ctx.strokeStyle = `rgba(255,255,255,${0.12 + fade * 0.4})`;
    ctx.lineWidth = 7 + fade * 9;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    // Brush strokes across the polished lane.
    if (i % 3 === 0) {
      ctx.strokeStyle = `rgba(120,160,185,${0.1 + fade * 0.25})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x - 9, b.y - 7);
      ctx.lineTo(b.x + 9, b.y + 7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStone(ctx, s, highlight) {
  const p = toPx(s.x, s.y);
  const r = RINK.stoneR * SCALE;
  const team = TEAMS[s.team];
  ctx.save();
  // Shadow.
  ctx.fillStyle = "rgba(30,55,75,0.28)";
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + 5, r, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body with a polished running band.
  const body = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.2, p.x, p.y, r);
  body.addColorStop(0, "#8b939c");
  body.addColorStop(0.7, "#5d666f");
  body.addColorStop(1, "#3f474f");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(240,248,252,0.75)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r - 2, 0, Math.PI * 2);
  ctx.stroke();
  // Coloured top and handle, rotating with the stone's curl.
  ctx.fillStyle = team.handle;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(p.x, p.y);
  ctx.rotate(s.angle);
  ctx.fillStyle = team.handleDark;
  roundRect(ctx, -r * 0.55, -3.2, r * 1.1, 6.4, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.arc(r * 0.34, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (highlight) {
    ctx.strokeStyle = "rgba(255,214,90,0.95)";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawSweeper(ctx, x, y, team, phase, flip) {
  const p = toPx(x, y);
  const t = TEAMS[team];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(flip ? -1 : 1, 1);
  const bob = Math.sin(phase * 14) * 2;
  // Legs in a sliding stride.
  ctx.strokeStyle = "#26313a";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 2 + bob);
  ctx.lineTo(-9, 16);
  ctx.moveTo(0, 2 + bob);
  ctx.lineTo(10, 14);
  ctx.stroke();
  // Torso leaning into the brush.
  ctx.strokeStyle = t.cloth;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, 2 + bob);
  ctx.lineTo(9, -12 + bob);
  ctx.stroke();
  // Head with a woollen hat.
  ctx.fillStyle = "#e8b98d";
  ctx.beginPath();
  ctx.arc(12, -17 + bob, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t.handle;
  ctx.beginPath();
  ctx.arc(12, -19 + bob, 6.2, Math.PI, Math.PI * 2);
  ctx.fill();
  // Broom, sweeping side to side.
  const sweep = Math.sin(phase * 14) * 10;
  ctx.strokeStyle = "#8a6a45";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(8, -8 + bob);
  ctx.lineTo(26, 12 + sweep * 0.4);
  ctx.stroke();
  ctx.fillStyle = "#d9c9a3";
  roundRect(ctx, 20, 10 + sweep * 0.4, 15, 6, 2);
  ctx.fill();
  ctx.restore();
}

function drawAim(ctx, state) {
  const path = state.previewPath;
  if (!path || path.length < 2) return;
  ctx.save();
  for (let i = 2; i < path.length; i += 2) {
    const p = toPx(path[i].x, path[i].y);
    const fade = 1 - i / path.length;
    ctx.fillStyle = `rgba(24,60,86,${0.25 + fade * 0.55})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const end = toPx(path[path.length - 1].x, path[path.length - 1].y);
  ctx.strokeStyle = "rgba(24,60,86,0.8)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(end.x, end.y, RINK.stoneR * SCALE, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function panel(ctx, x, y, w, h, fill = "rgba(16,34,46,0.92)") {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHud(ctx, state) {
  panel(ctx, 24, 18, 1232, 104);
  ctx.fillStyle = "#f2f7fa";
  ctx.font = "700 30px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("Broomweather", 44, 58);
  ctx.font = "italic 15px Georgia, serif";
  ctx.fillStyle = "#b9d2de";
  ctx.fillText("curling on slow ice", 46, 82);

  // Scoreboard: ends across the top, totals at the right.
  const x0 = 430;
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillStyle = "#8fb2c4";
  ctx.textAlign = "center";
  for (let e = 0; e < state.endsTotal; e++) {
    ctx.fillText(String(e + 1), x0 + e * 44 + 20, 42);
  }
  ctx.fillText("TOTAL", x0 + state.endsTotal * 44 + 34, 42);
  TEAMS.forEach((team, ti) => {
    const y = 66 + ti * 34;
    ctx.fillStyle = team.handle;
    ctx.beginPath();
    ctx.arc(292, y - 6, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f2f7fa";
    ctx.font = "700 17px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(team.name, 308, y);
    ctx.textAlign = "center";
    ctx.font = "600 17px system-ui, sans-serif";
    for (let e = 0; e < state.endsTotal; e++) {
      const v = state.endScores[e]?.[ti];
      ctx.fillStyle = e === state.end - 1 && state.phase !== "matchOver" ? "#ffd65a" : "#dbe9f0";
      ctx.fillText(v === undefined ? "·" : String(v), x0 + e * 44 + 20, y);
    }
    ctx.font = "800 22px system-ui, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(state.scores[ti]), x0 + state.endsTotal * 44 + 34, y + 1);
  });

  // End, hammer and stones remaining.
  const infoX = 720;
  ctx.textAlign = "left";
  ctx.font = "700 19px system-ui, sans-serif";
  ctx.fillStyle = "#f2f7fa";
  const endLabel = state.phase === "matchOver" ? "Match over" : `End ${state.end} of ${state.endsTotal}`;
  ctx.fillText(endLabel, infoX, 52);
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.fillStyle = "#b9d2de";
  ctx.fillText(`Hammer: ${TEAMS[state.hammer].name}`, infoX, 78);
  ctx.fillText(`Style points  ${state.style[0]} – ${state.style[1]}`, infoX, 102);
  // Hammer icon: a small mallet beside the team that throws last.
  ctx.save();
  ctx.translate(infoX + 150, 70);
  ctx.rotate(-0.6);
  ctx.fillStyle = "#c9a86a";
  ctx.fillRect(-3, -4, 6, 22);
  ctx.fillStyle = "#8a6a45";
  roundRect(ctx, -11, -14, 22, 12, 3);
  ctx.fill();
  ctx.restore();

  // Stones remaining as pips for the team to throw.
  const pipX = 1030;
  TEAMS.forEach((team, ti) => {
    const y = 52 + ti * 34;
    ctx.fillStyle = "#8fb2c4";
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(team.short, pipX, y + 4);
    for (let i = 0; i < state.stonesPerEnd; i++) {
      const thrown = state.thrownCount[ti] > i;
      ctx.fillStyle = thrown ? "rgba(255,255,255,0.16)" : team.handle;
      ctx.beginPath();
      ctx.arc(pipX + 52 + i * 26, y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  const w = Math.min(860, 140 + state.banner.length * 11);
  panel(ctx, (VIEW.width - w) / 2, 556, w, 52, "rgba(13,28,39,0.94)");
  ctx.fillStyle = "#f6e7bd";
  ctx.font = "600 21px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(state.banner, VIEW.width / 2, 589);
}

function drawControls(ctx, state) {
  state.buttons = [];
  if (state.phase === "aim" && state.humanTurn) {
    // Called-shot selector.
    const y = 636;
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.fillStyle = "#cfe2ec";
    ctx.textAlign = "left";
    ctx.fillText("Call the shot:", 36, y + 22);
    CALLED_SHOTS.forEach((shot, i) => {
      const x = 150 + i * 150;
      const active = state.calledShot === shot.id;
      panel(ctx, x, y, 138, 44, active ? "rgba(214,69,51,0.92)" : "rgba(22,44,59,0.92)");
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 16px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(shot.name, x + 69, y + 20);
      ctx.font = "500 11px system-ui, sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.fillText(shot.blurb, x + 69, y + 36);
      state.buttons.push({ id: `call:${shot.id}`, x, y, w: 138, h: 44 });
    });
    // Curl selector.
    const cx = 790;
    ctx.fillStyle = "#cfe2ec";
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Curl:", cx, y + 22);
    [["-1", "◀ in"], ["0", "straight"], ["1", "out ▶"]].forEach(([value, label], i) => {
      const x = cx + 48 + i * 104;
      const active = state.curl === Number(value);
      panel(ctx, x, y, 94, 44, active ? "rgba(44,95,156,0.95)" : "rgba(22,44,59,0.92)");
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, x + 47, y + 28);
      state.buttons.push({ id: `curl:${value}`, x, y, w: 94, h: 44 });
    });
  }
  // Power meter while charging, plus a hint line.
  if (state.phase === "charging") {
    const x = 340;
    const w = 600;
    panel(ctx, x - 14, 622, w + 28, 62);
    ctx.fillStyle = "#cfe2ec";
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Weight", x, 644);
    const frac = state.powerFrac;
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, "#57b06a");
    grad.addColorStop(0.62, "#e9b93b");
    grad.addColorStop(1, "#d64533");
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    roundRect(ctx, x, 652, w, 16, 8);
    ctx.fill();
    ctx.fillStyle = grad;
    roundRect(ctx, x, 652, Math.max(16, w * frac), 16, 8);
    ctx.fill();
    // Draw-weight marker.
    const drawFrac = 0.58;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + w * drawFrac - 1, 648, 2, 24);
    ctx.font = "500 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("draw", x + w * drawFrac, 640);
  } else if (state.phase === "aim" && state.humanTurn) {
    ctx.fillStyle = "rgba(207,226,236,0.9)";
    ctx.font = "500 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Move the mouse to aim · hold mouse or Space to charge weight · release to throw · A/D curl · arrows fine aim", VIEW.width / 2, 706);
  } else if (state.phase === "sliding" && state.humanTurn) {
    ctx.fillStyle = "rgba(207,226,236,0.95)";
    ctx.font = "600 16px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Sweep! Wiggle the mouse or hold S to polish the ice", VIEW.width / 2, 706);
  }
}

function drawOverlay(ctx, state) {
  if (state.phase !== "menu" && state.phase !== "matchOver") return;
  ctx.fillStyle = "rgba(8,20,29,0.62)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 640;
  const h = state.phase === "menu" ? 470 : 380;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2 + 30;
  panel(ctx, x, y, w, h, "rgba(14,32,45,0.97)");
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e7bd";
  ctx.font = "700 44px Georgia, serif";
  ctx.fillText("Broomweather", VIEW.width / 2, y + 66);
  ctx.font = "italic 18px Georgia, serif";
  ctx.fillStyle = "#b9d2de";
  ctx.fillText("curling on slow ice — four ends, four stones, one hammer", VIEW.width / 2, y + 96);

  state.buttons = [];
  if (state.phase === "menu") {
    ctx.font = "500 16px system-ui, sans-serif";
    ctx.fillStyle = "#e6f0f5";
    const lines = [
      "Aim with the mouse, charge the weight, and call your shot",
      "before you throw: draw, guard, takeout or freeze for style points.",
      "Sweep to carry the stone farther and straighten its curl.",
      "Closest stone to the button scores the end. Hammer throws last.",
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + 140 + i * 26));
    const options = [
      ["mode:ai-club", "Play the Club skip"],
      ["mode:ai-skip", "Play the Skip"],
      ["mode:ai-champion", "Play the Champion"],
      ["mode:2p", "Two players, one mouse"],
    ];
    options.forEach(([id, label], i) => {
      const bx = VIEW.width / 2 - 190;
      const by = y + 262 + i * 48;
      panel(ctx, bx, by, 380, 40, i === 1 ? "rgba(214,69,51,0.92)" : "rgba(28,54,72,0.95)");
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 17px system-ui, sans-serif";
      ctx.fillText(label, VIEW.width / 2, by + 26);
      state.buttons.push({ id, x: bx, y: by, w: 380, h: 40 });
    });
  } else {
    const winner = state.winner;
    ctx.font = "700 30px Georgia, serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(
      winner === -1 ? "An honourable draw" : `${TEAMS[winner].name} take the match`,
      VIEW.width / 2, y + 150,
    );
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.fillStyle = "#dbe9f0";
    ctx.fillText(
      `Ember ${state.scores[0]} — ${state.scores[1]} Fjord · style ${state.style[0]}–${state.style[1]}`,
      VIEW.width / 2, y + 196,
    );
    const bx = VIEW.width / 2 - 160;
    const by = y + 250;
    panel(ctx, bx, by, 320, 48, "rgba(214,69,51,0.92)");
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 18px system-ui, sans-serif";
    ctx.fillText("Play again", VIEW.width / 2, by + 31);
    state.buttons.push({ id: "restart", x: bx, y: by, w: 320, h: 48 });
  }
}

export function render(ctx, state) {
  drawSheet(ctx);
  drawBrushTrail(ctx, state.trail);
  if (state.phase === "aim" || state.phase === "charging") drawAim(ctx, state);

  const counting = new Set((state.counting ?? []).map((s) => s.id));
  for (const s of state.stones) {
    if (!s.removed) drawStone(ctx, s, counting.has(s.id));
  }
  if (state.aimStone && (state.phase === "aim" || state.phase === "charging")) {
    drawStone(ctx, state.aimStone, false);
  }

  // Sweepers flank the thrown stone while it slides.
  const thrown = state.stones.find((s) => s.id === state.thrownId && !s.removed);
  if (thrown && thrown.moving) {
    const sweepPhase = state.time;
    drawSweeper(ctx, thrown.x + 2.4, thrown.y - 3.0, thrown.team, sweepPhase, false);
    drawSweeper(ctx, thrown.x + 2.4, thrown.y + 3.0, thrown.team, sweepPhase + 0.4, false);
  }

  // Distance readout for the shot stone.
  const live = state.stones.filter((s) => !s.removed);
  const inHouseStones = live
    .filter((s) => distToButton(s) <= RINK.rings[0] + RINK.stoneR)
    .sort((a, b) => distToButton(a) - distToButton(b));
  if (inHouseStones.length > 0 && state.phase !== "menu") {
    const shot = inHouseStones[0];
    const p = toPx(shot.x, shot.y);
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(16,34,46,0.85)";
    const label = `shot: ${TEAMS[shot.team].name}`;
    const w = ctx.measureText(label).width + 18;
    roundRect(ctx, p.x - w / 2, p.y - 44, w, 22, 8);
    ctx.fill();
    ctx.fillStyle = "#ffd65a";
    ctx.fillText(label, p.x, p.y - 29);
  }

  drawHud(ctx, state);
  drawBanner(ctx, state);
  drawControls(ctx, state);
  drawOverlay(ctx, state);
}
