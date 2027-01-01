// Canvas rendering for Broomweather: Aurora Nights. A floodlit sheet
// under a polar sky — animated aurora ribbons and snowfall, aurora light
// reflected in the ice, a big glowing house, chunky granite stones with
// specular highlights, glowing brush trails, collision shockwaves,
// scoring confetti, and full menu / challenge / feats / settlement
// screens. Everything is paths and gradients: no image assets, offline.
//
// The sheet is drawn with a piecewise horizontal scale that compresses
// the empty mid-sheet and stretches the house end, so the stones and
// rings read big while the whole sheet stays on screen.

import { VIEW, RINK, TEAMS, CALLED_SHOTS, DIFFICULTY, FORMATS } from "./config.js";
import { distToButton } from "./physics.js";
import { CHALLENGES } from "./challenges.js";
import { FEATS, featProgress, featsUnlockedCount } from "./feats.js";

const X_MAP = [
  [0, 34], [12, 148], [27, 328], [45, 468], [66, 638],
  [77, 788], [84, 904], [93, 1064], [100, 1172], [104, 1230],
];
const Y_CENTRE = 388;
const Y_SCALE = 13.8;
export const STONE_PX = 16.5;

function mapX(x) {
  if (x <= X_MAP[0][0]) return X_MAP[0][1] + x * 9;
  for (let i = 1; i < X_MAP.length; i++) {
    if (x <= X_MAP[i][0]) {
      const [x0, p0] = X_MAP[i - 1];
      const [x1, p1] = X_MAP[i];
      return p0 + ((x - x0) / (x1 - x0)) * (p1 - p0);
    }
  }
  return X_MAP[X_MAP.length - 1][1] + (x - 104) * 12;
}

function unmapX(px) {
  if (px <= X_MAP[0][1]) return (px - X_MAP[0][1]) / 9;
  for (let i = 1; i < X_MAP.length; i++) {
    if (px <= X_MAP[i][1]) {
      const [x0, p0] = X_MAP[i - 1];
      const [x1, p1] = X_MAP[i];
      return x0 + ((px - p0) / (p1 - p0)) * (x1 - x0);
    }
  }
  return 104 + (px - X_MAP[X_MAP.length - 1][1]) / 12;
}

export function toPx(x, y) {
  return { x: mapX(x), y: Y_CENTRE + (y - RINK.centreY) * Y_SCALE };
}

export function toRink(px, py) {
  return { x: unmapX(px), y: RINK.centreY + (py - Y_CENTRE) / Y_SCALE };
}

// Deterministic stars, pebble texture and snowfall seeds, so every frame
// (and every screenshot) is stable.
function seeded(count, fn) {
  let seed = 987654321;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  return Array.from({ length: count }, () => fn(rand));
}
const STARS = seeded(170, (r) => ({ x: r() * 1280, y: r() * 300, r: 0.6 + r() * 1.6, a: 0.25 + r() * 0.75 }));
const PEBBLES = seeded(1100, (r) => ({ x: r() * 104, y: r() * 32 - 1, r: 0.6 + r() * 1.7, a: 0.05 + r() * 0.13 }));
const SNOW = seeded(110, (r) => ({ x: r() * 1280, y: r() * 720, r: 1 + r() * 2.4, speed: 14 + r() * 30, sway: r() * 6.28 }));
const CRACKS = seeded(26, (r) => ({ x: 20 + r() * 78, y: 2 + r() * 26, len: 2 + r() * 5, ang: r() * 6.28 }));

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = "rgba(10,26,40,0.92)") {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(150,220,255,0.22)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

// A labelled button that registers itself for pointer hit-testing.
function button(ctx, state, id, x, y, w, h, label, opts = {}) {
  const fill = opts.fill ?? "rgba(24,54,78,0.95)";
  ctx.save();
  if (opts.glow) {
    ctx.shadowColor = opts.glow;
    ctx.shadowBlur = 22;
  }
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, opts.radius ?? 12);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = opts.active ? "#ffd65a" : "rgba(170,225,255,0.35)";
  ctx.lineWidth = opts.active ? 2.6 : 1.2;
  roundRect(ctx, x, y, w, h, opts.radius ?? 12);
  ctx.stroke();
  ctx.fillStyle = opts.colour ?? "#ffffff";
  ctx.font = opts.font ?? "700 17px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + (opts.sub ? -9 : 1));
  if (opts.sub) {
    ctx.font = "500 12.5px system-ui, sans-serif";
    ctx.fillStyle = "rgba(220,240,250,0.85)";
    ctx.fillText(opts.sub, x + w / 2, y + h / 2 + 13);
  }
  ctx.textBaseline = "alphabetic";
  state.buttons.push({ id, x, y, w, h });
}

function starsText(n) {
  return "★".repeat(n) + "☆".repeat(Math.max(0, 3 - n));
}

// ---- Sky, aurora, snowfall -------------------------------------------------

function drawSky(ctx, state) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, "#04101f");
  sky.addColorStop(0.45, "#0a2438");
  sky.addColorStop(1, "#0d2f42");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  for (const s of STARS) {
    ctx.fillStyle = `rgba(230,245,255,${s.a * (0.7 + 0.3 * Math.sin(state.time * 1.7 + s.x))})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Moon with a halo, top right.
  const moon = ctx.createRadialGradient(1186, 52, 4, 1186, 52, 70);
  moon.addColorStop(0, "rgba(240,248,255,0.9)");
  moon.addColorStop(0.25, "rgba(200,230,250,0.35)");
  moon.addColorStop(1, "rgba(200,230,250,0)");
  ctx.fillStyle = moon;
  ctx.fillRect(1100, 0, 180, 140);
  ctx.fillStyle = "#eef6fc";
  ctx.beginPath();
  ctx.arc(1186, 52, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(170,200,220,0.5)";
  ctx.beginPath();
  ctx.arc(1179, 47, 4, 0, Math.PI * 2);
  ctx.arc(1192, 58, 3, 0, Math.PI * 2);
  ctx.fill();

  // Aurora ribbons: three translucent sine curtains drifting slowly.
  const ribbons = [
    { base: 34, amp: 26, colour: "rgba(64,255,170,", width: 46, speed: 0.16 },
    { base: 66, amp: 34, colour: "rgba(53,196,232,", width: 58, speed: 0.11 },
    { base: 20, amp: 18, colour: "rgba(178,120,255,", width: 34, speed: 0.2 },
  ];
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const rib of ribbons) {
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      for (let x = -20; x <= 1300; x += 26) {
        const y = rib.base + layer * 13
          + Math.sin(x / 230 + state.time * rib.speed + layer) * rib.amp
          + Math.sin(x / 97 - state.time * rib.speed * 0.7) * 8;
        if (x === -20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `${rib.colour}${0.10 - layer * 0.025})`;
      ctx.lineWidth = rib.width - layer * 12;
      ctx.lineCap = "round";
      ctx.stroke();
    }
  }
  ctx.restore();

  // Pine silhouettes along the far bank.
  ctx.fillStyle = "#06182a";
  for (let i = 0; i < 34; i++) {
    const x = i * 39 + ((i * 53) % 17);
    const h = 26 + ((i * 37) % 30);
    const yBase = 152;
    ctx.beginPath();
    ctx.moveTo(x, yBase);
    ctx.lineTo(x + 9, yBase - h);
    ctx.lineTo(x + 18, yBase);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 3, yBase - h * 0.45);
    ctx.lineTo(x + 9, yBase - h * 1.18);
    ctx.lineTo(x + 15, yBase - h * 0.45);
    ctx.closePath();
    ctx.fill();
  }
}

function drawSnowfall(ctx, state) {
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (const f of SNOW) {
    const y = (f.y + state.time * f.speed) % 740 - 10;
    const x = f.x + Math.sin(state.time * 0.9 + f.sway) * 14;
    ctx.globalAlpha = 0.35 + f.r * 0.18;
    ctx.beginPath();
    ctx.arc(x, y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- The sheet ---------------------------------------------------------------

function drawSheet(ctx, state) {
  const tl = toPx(-0.5, -1.6);
  const br = toPx(103.5, 31.6);
  // Snow banks and dark boards around the ice.
  ctx.fillStyle = "#dceef7";
  roundRect(ctx, tl.x - 20, tl.y - 20, br.x - tl.x + 40, br.y - tl.y + 40, 26);
  ctx.fill();
  ctx.fillStyle = "#3d2c20";
  roundRect(ctx, tl.x - 12, tl.y - 12, br.x - tl.x + 24, br.y - tl.y + 24, 20);
  ctx.fill();
  ctx.fillStyle = "#54402c";
  roundRect(ctx, tl.x - 6, tl.y - 6, br.x - tl.x + 12, br.y - tl.y + 12, 16);
  ctx.fill();

  // Ice: deep teal at the edges, bright floodlit centre.
  const ice = ctx.createLinearGradient(tl.x, tl.y, br.x, br.y);
  ice.addColorStop(0, "#6fb3d2");
  ice.addColorStop(0.35, "#93c9e2");
  ice.addColorStop(0.72, "#bfe2f0");
  ice.addColorStop(1, "#84bcd8");
  ctx.fillStyle = ice;
  roundRect(ctx, tl.x, tl.y, br.x - tl.x, br.y - tl.y, 12);
  ctx.fill();

  ctx.save();
  roundRect(ctx, tl.x, tl.y, br.x - tl.x, br.y - tl.y, 12);
  ctx.clip();

  // Aurora light reflected in the ice: soft diagonal curtains.
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  const refl = [
    ["rgba(64,255,170,0.42)", 180, 0.5],
    ["rgba(53,196,232,0.40)", 520, 0.34],
    ["rgba(178,120,255,0.32)", 880, 0.62],
  ];
  for (const [colour, cx, tilt] of refl) {
    const g = ctx.createLinearGradient(cx - 150, tl.y, cx + 150, br.y);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, colour);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(cx, Y_CENTRE);
    ctx.rotate(tilt);
    ctx.fillRect(-170, -330, 340, 660);
    ctx.restore();
  }
  ctx.restore();

  // Floodlight pools.
  for (const fx of [240, 640, 1020]) {
    const pool = ctx.createRadialGradient(fx, Y_CENTRE, 30, fx, Y_CENTRE, 330);
    pool.addColorStop(0, "rgba(255,255,240,0.10)");
    pool.addColorStop(1, "rgba(255,255,240,0)");
    ctx.fillStyle = pool;
    ctx.fillRect(fx - 330, tl.y, 660, br.y - tl.y);
  }

  // Pebble texture and hairline cracks.
  for (const p of PEBBLES) {
    const q = toPx(p.x, p.y);
    ctx.fillStyle = `rgba(255,255,255,${p.a})`;
    ctx.beginPath();
    ctx.arc(q.x, q.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(90,140,170,0.20)";
  ctx.lineWidth = 1;
  for (const c of CRACKS) {
    const a = toPx(c.x, c.y);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(a.x + Math.cos(c.ang) * c.len * 9, a.y + Math.sin(c.ang) * c.len * 6);
    ctx.lineTo(a.x + Math.cos(c.ang + 0.7) * c.len * 13, a.y + Math.sin(c.ang + 0.7) * c.len * 9);
    ctx.stroke();
  }
  // Skate-scuff arcs sweeping around the house.
  ctx.strokeStyle = "rgba(70,130,165,0.16)";
  ctx.lineWidth = 2.4;
  const centre = toPx(RINK.teeX, RINK.centreY);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y, (RINK.rings[0] + 1.4 + i * 1.1) * 17, (RINK.rings[0] + 1.4 + i * 1.1) * Y_SCALE, 0, Math.PI * 0.62, Math.PI * 1.5);
    ctx.stroke();
  }

  // The house: glowing painted rings, big and unmissable.
  const ringColours = ["#1f6fd6", "#f6fbff", "#e23b2e", "#f6fbff"];
  ctx.save();
  ctx.shadowColor = "rgba(53,196,232,0.75)";
  ctx.shadowBlur = 26;
  RINK.rings.forEach((r, i) => {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y, r * 17, r * Y_SCALE, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
  // Ring edge highlights so the paint looks frozen under glass.
  RINK.rings.forEach((r) => {
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y, r * 17, r * Y_SCALE, 0, Math.PI * 1.05, Math.PI * 1.65);
    ctx.stroke();
  });
  ctx.fillStyle = "#10222f";
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 4, 0, Math.PI * 2);
  ctx.fill();

  // Challenge target pocket.
  const spot = state.challenge?.def?.spot;
  if (spot && state.context === "challenge") {
    const p = toPx(spot.x, spot.y);
    const pulse = 1 + Math.sin(state.time * 4) * 0.06;
    ctx.strokeStyle = "#ffd65a";
    ctx.lineWidth = 3.4;
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, spot.r * 17 * pulse, spot.r * Y_SCALE * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,214,90,0.16)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, spot.r * 17, spot.r * Y_SCALE, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lines: centre, tee, hog lines, back line, side lines.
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
  line(1, RINK.centreY, 102, RINK.centreY, "rgba(31,111,214,0.45)", 2.4);
  line(RINK.teeX, -0.8, RINK.teeX, 30.8, "rgba(31,111,214,0.4)", 2.4);
  line(RINK.hogNearX, -0.8, RINK.hogNearX, 30.8, "rgba(226,59,46,0.85)", 6);
  line(RINK.hogFarX, -0.8, RINK.hogFarX, 30.8, "rgba(226,59,46,0.85)", 6);
  line(RINK.backLineX, -0.8, RINK.backLineX, 30.8, "rgba(31,111,214,0.65)", 3.4);
  line(1, 0, 102, 0, "rgba(31,111,214,0.6)", 3);
  line(1, 30, 102, 30, "rgba(31,111,214,0.6)", 3);
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.fillStyle = "rgba(160,40,30,0.85)";
  ctx.textAlign = "center";
  const hog = toPx(RINK.hogFarX, 1.6);
  ctx.fillText("HOG LINE", hog.x, hog.y);
  const tee = toPx(RINK.teeX, 29.2);
  ctx.fillStyle = "rgba(20,70,130,0.8)";
  ctx.fillText("THE HOUSE", tee.x, tee.y);

  // The hack: two rubber footholds with frost on them.
  const hack = toPx(RINK.hackX, RINK.centreY);
  ctx.fillStyle = "#26313a";
  roundRect(ctx, hack.x - 20, hack.y - 34, 13, 27, 4);
  ctx.fill();
  roundRect(ctx, hack.x - 20, hack.y + 7, 13, 27, 4);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  roundRect(ctx, hack.x - 20, hack.y - 34, 13, 5, 2);
  ctx.fill();
  roundRect(ctx, hack.x - 20, hack.y + 7, 13, 5, 2);
  ctx.fill();
  ctx.restore();

  // Sponsor-style boards text along the near bank.
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.fillStyle = "rgba(16,60,96,0.55)";
  ctx.textAlign = "center";
  ctx.fillText("B R O O M W E A T H E R   ·   A U R O R A   N I G H T S   ·   E M B E R   v   F J O R D", 500, tl.y + 26);
}

// ---- Trail, aim preview, stones, sweepers -----------------------------------

function drawBrushTrail(ctx, trail) {
  if (!trail || trail.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Outer glow pass, then the polished lane, then brush cross-strokes.
  for (const [width, style] of [[26, "rgba(127,231,196,0.16)"], [15, "rgba(255,255,255,0.38)"]]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    trail.forEach((pt, i) => {
      const p = toPx(pt.x, pt.y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
  }
  for (let i = 3; i < trail.length; i += 3) {
    const b = toPx(trail[i].x, trail[i].y);
    const fade = i / trail.length;
    ctx.strokeStyle = `rgba(70,130,165,${0.08 + fade * 0.2})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(b.x - 11, b.y - 9);
    ctx.lineTo(b.x + 11, b.y + 9);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAim(ctx, state) {
  const path = state.previewPath;
  if (!path || path.length < 2) return;
  ctx.save();
  for (let i = 2; i < path.length; i += 2) {
    const p = toPx(path[i].x, path[i].y);
    const fade = 1 - i / path.length;
    ctx.fillStyle = `rgba(16,70,110,${0.3 + fade * 0.6})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.6 - fade * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(127,231,196,${0.25 + fade * 0.5})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Predicted resting place: ghost stone, pulsing ring, verdict chip.
  const info = state.previewInfo;
  const end = toPx(path[path.length - 1].x, path[path.length - 1].y);
  const pulse = 1 + Math.sin(state.time * 5) * 0.08;
  ctx.strokeStyle = "rgba(255,214,90,0.95)";
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.arc(end.x, end.y, STONE_PX * pulse + 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = TEAMS[state.turnTeam].glow;
  ctx.beginPath();
  ctx.arc(end.x, end.y, STONE_PX * 0.62, 0, Math.PI * 2);
  ctx.fill();
  if (info?.label) {
    ctx.font = "700 15px system-ui, sans-serif";
    const w = ctx.measureText(info.label).width + 24;
    const cx = Math.max(90, Math.min(1190, end.x));
    const cy = Math.max(176, end.y - 52);
    panel(ctx, cx - w / 2, cy - 17, w, 34, "rgba(10,30,46,0.94)");
    ctx.fillStyle = "#ffd65a";
    ctx.textAlign = "center";
    ctx.fillText(info.label, cx, cy + 5);
  }
  ctx.restore();
}

function drawStone(ctx, s, opts = {}) {
  const p = toPx(s.x, s.y);
  const r = STONE_PX;
  const team = TEAMS[s.team];
  ctx.save();
  // Team-coloured glow pool under the stone.
  const glow = ctx.createRadialGradient(p.x, p.y + 4, 2, p.x, p.y + 4, r * 1.9);
  glow.addColorStop(0, team.glow);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 4, r * 1.9, r * 1.35, 0, 0, Math.PI * 2);
  ctx.fill();
  // Contact shadow.
  ctx.fillStyle = "rgba(18,45,66,0.4)";
  ctx.beginPath();
  ctx.ellipse(p.x + 4, p.y + 7, r, r * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body, polished running band, frosty rim.
  const body = ctx.createRadialGradient(p.x - r * 0.38, p.y - r * 0.45, r * 0.15, p.x, p.y, r);
  body.addColorStop(0, "#a7b2bc");
  body.addColorStop(0.55, "#6b767f");
  body.addColorStop(0.85, "#454f58");
  body.addColorStop(1, "#2f383f");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(245,252,255,0.9)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r - 2.2, 0, Math.PI * 2);
  ctx.stroke();
  // Coloured top insert with its own shading.
  const top = ctx.createRadialGradient(p.x - r * 0.25, p.y - r * 0.3, r * 0.1, p.x, p.y, r * 0.66);
  top.addColorStop(0, "#ffffff");
  top.addColorStop(0.25, team.handle);
  top.addColorStop(1, team.handleDark);
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.66, 0, Math.PI * 2);
  ctx.fill();
  // Handle, rotating with the stone's curl.
  ctx.translate(p.x, p.y);
  ctx.rotate(s.angle);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  roundRect(ctx, -r * 0.58, -2.4, r * 1.16, 7.6, 3.6);
  ctx.fill();
  ctx.fillStyle = team.handleDark;
  roundRect(ctx, -r * 0.58, -4.2, r * 1.16, 7.6, 3.6);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  roundRect(ctx, -r * 0.58, -4.2, r * 1.16, 2.6, 1.6);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(r * 0.36, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (opts.counting) {
    ctx.strokeStyle = "rgba(255,214,90,0.98)";
    ctx.lineWidth = 3.4;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -state_time * 22;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (opts.target) {
    const pulse = 1 + Math.sin(state_time * 4.5) * 0.1;
    ctx.strokeStyle = "#ff5470";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (r + 8) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ff5470";
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TARGET", p.x, p.y - r - 16);
  }
}

// Module-level clock so stone rings can pulse without threading state.
let state_time = 0;

function drawSweeper(ctx, x, y, team, phase, flip) {
  const p = toPx(x, y);
  const t = TEAMS[team];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale((flip ? -1 : 1) * 1.45, 1.45);
  const bob = Math.sin(phase * 15) * 2;
  ctx.fillStyle = "rgba(18,45,66,0.3)";
  ctx.beginPath();
  ctx.ellipse(2, 18, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs in a sliding stride, skates flashing.
  ctx.strokeStyle = "#1d2831";
  ctx.lineWidth = 5.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 2 + bob);
  ctx.lineTo(-10, 16);
  ctx.moveTo(0, 2 + bob);
  ctx.lineTo(11, 14);
  ctx.stroke();
  ctx.strokeStyle = "#cfe6f2";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, 17);
  ctx.lineTo(-6, 17);
  ctx.moveTo(7, 15);
  ctx.lineTo(15, 15);
  ctx.stroke();
  // Torso leaning into the brush, team colours.
  ctx.strokeStyle = t.cloth;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(0, 2 + bob);
  ctx.lineTo(9, -12 + bob);
  ctx.stroke();
  ctx.strokeStyle = t.handle;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(2, -3 + bob);
  ctx.lineTo(9, -12 + bob);
  ctx.stroke();
  // Head, woollen hat, scarf trailing.
  ctx.fillStyle = "#e8b98d";
  ctx.beginPath();
  ctx.arc(12, -17 + bob, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t.handle;
  ctx.beginPath();
  ctx.arc(12, -19 + bob, 6.5, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(12, -25 + bob, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = t.handle;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(7, -13 + bob);
  ctx.quadraticCurveTo(-4, -10 + bob + Math.sin(phase * 9) * 2, -11, -6 + bob);
  ctx.stroke();
  // Broom sweeping side to side.
  const sweep = Math.sin(phase * 15) * 11;
  ctx.strokeStyle = "#8a6a45";
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(8, -8 + bob);
  ctx.lineTo(27, 12 + sweep * 0.4);
  ctx.stroke();
  ctx.fillStyle = "#e8482f";
  roundRect(ctx, 20, 9 + sweep * 0.4, 17, 7, 2.4);
  ctx.fill();
  ctx.fillStyle = "#f2e3c2";
  roundRect(ctx, 20, 14 + sweep * 0.4, 17, 3.4, 1.6);
  ctx.fill();
  ctx.restore();
}

// ---- Effects layer -------------------------------------------------------------

function drawEffects(ctx, state) {
  const fx = state.effects;
  if (!fx) return;
  for (const w of fx.shockwaves) {
    const p = toPx(w.x, w.y);
    const t = w.age / w.life;
    ctx.strokeStyle = `rgba(255,240,200,${(1 - t) * 0.85})`;
    ctx.lineWidth = 4.5 * (1 - t) + 1;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 14 + t * (70 + w.strength * 70), (14 + t * (70 + w.strength * 70)) * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(127,231,196,${(1 - t) * 0.6})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 8 + t * 46, (8 + t * 46) * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const p of fx.particles) {
    const q = toPx(p.x, p.y);
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(q.x, q.y, p.size * 17, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawConfetti(ctx, state) {
  const fx = state.effects;
  if (!fx) return;
  for (const c of fx.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.max(0, 1 - c.age / c.life);
    ctx.fillStyle = c.colour;
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawToasts(ctx, state) {
  const toasts = state.effects?.toasts ?? [];
  toasts.slice(0, 2).forEach((toast, i) => {
    const slide = Math.min(1, toast.age / 0.35);
    const fade = toast.age > toast.life - 0.5 ? (toast.life - toast.age) / 0.5 : 1;
    const w = 380;
    const x = VIEW.width - w - 24 + (1 - slide) * 60;
    const y = 142 + i * 74;
    ctx.save();
    ctx.globalAlpha = fade;
    panel(ctx, x, y, w, 64, "rgba(46,32,8,0.95)");
    ctx.strokeStyle = "#ffd65a";
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, 64, 14);
    ctx.stroke();
    ctx.fillStyle = "#ffd65a";
    ctx.font = "800 19px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`★ FEAT — ${toast.title}`, x + 18, y + 27);
    ctx.fillStyle = "#f6e7bd";
    ctx.font = "500 14.5px system-ui, sans-serif";
    ctx.fillText(toast.blurb, x + 18, y + 49);
    ctx.restore();
  });
}

// ---- HUD -----------------------------------------------------------------------

function drawIconButtons(ctx, state) {
  const inGame = ["aim", "charging", "sliding", "endBreak"].includes(state.phase);
  if (!inGame) return;
  const items = [
    ["pause", state.paused ? "▶" : "❚❚", "pause"],
    ["restart", "↻", "restart"],
    ["sound", state.progress.soundOn ? "♪" : "✕♪", "sound"],
    ["music", state.progress.musicOn ? "♫" : "✕♫", "music"],
    ["menu", "☰", "menu"],
  ];
  items.forEach(([id, glyph, label], i) => {
    const x = 1046 + i * 44;
    button(ctx, state, id, x, 26, 40, 40, glyph, {
      font: "700 17px system-ui, sans-serif",
      fill: "rgba(24,54,78,0.92)",
    });
    ctx.fillStyle = "rgba(185,210,222,0.9)";
    ctx.font = "600 10.5px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, x + 20, 80);
  });
}

function drawHud(ctx, state) {
  panel(ctx, 20, 14, 1240, 118, "rgba(8,24,38,0.90)");
  ctx.textAlign = "left";
  ctx.fillStyle = "#f6e7bd";
  ctx.font = "800 34px Georgia, serif";
  ctx.fillText("Broomweather", 40, 58);
  ctx.font = "italic 700 16px Georgia, serif";
  ctx.fillStyle = "#7fe7c4";
  ctx.fillText("AURORA NIGHTS", 42, 84);
  ctx.font = "500 13px system-ui, sans-serif";
  ctx.fillStyle = "#b9d2de";
  ctx.fillText("curling on slow ice", 42, 106);

  if (state.context === "challenge" && state.challenge) {
    const ch = state.challenge;
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 27px system-ui, sans-serif";
    ctx.fillText(`Challenge ${ch.index + 1} — ${ch.def.name}`, 330, 56);
    ctx.font = "600 17px system-ui, sans-serif";
    ctx.fillStyle = "#ffd65a";
    ctx.fillText(ch.def.goal, 330, 86);
    ctx.font = "500 14.5px system-ui, sans-serif";
    ctx.fillStyle = "#b9d2de";
    ctx.fillText(ch.def.detail, 330, 110);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 20px system-ui, sans-serif";
    ctx.fillText(`Stones left: ${ch.throwsLeft}`, 1028, 56);
    ctx.fillStyle = "#ffd65a";
    ctx.font = "700 20px system-ui, sans-serif";
    ctx.fillText(starsText(state.progress.challengeStars[ch.def.id] ?? 0), 1028, 88);
    drawIconButtons(ctx, state);
    return;
  }

  // Scoreboard: one column per end, big totals.
  const colW = state.endsTotal > 4 ? 34 : 46;
  const x0 = 470;
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.fillStyle = "#8fb2c4";
  ctx.textAlign = "center";
  for (let e = 0; e < state.endsTotal; e++) {
    ctx.fillText(String(e + 1), x0 + e * colW + colW / 2, 40);
  }
  const totalX = x0 + state.endsTotal * colW + 30;
  ctx.fillText("TOTAL", totalX, 40);
  TEAMS.forEach((team, ti) => {
    const y = 74 + ti * 40;
    ctx.fillStyle = team.handle;
    ctx.beginPath();
    ctx.arc(300, y - 7, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#f2f7fa";
    ctx.font = "800 20px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(team.name, 320, y);
    if (state.hammer === ti && state.phase !== "matchOver") {
      ctx.fillStyle = "rgba(255,214,90,0.92)";
      roundRect(ctx, 394, y - 17, 64, 20, 10);
      ctx.fill();
      ctx.fillStyle = "#4a3205";
      ctx.font = "800 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("HAMMER", 426, y - 3);
      ctx.textAlign = "left";
    }
    ctx.textAlign = "center";
    for (let e = 0; e < state.endsTotal; e++) {
      const v = state.endScores[e]?.[ti];
      ctx.font = "700 19px system-ui, sans-serif";
      ctx.fillStyle = e === state.end - 1 && state.phase !== "matchOver" ? "#ffd65a" : "#dbe9f0";
      ctx.fillText(v === undefined ? "·" : String(v), x0 + e * colW + colW / 2, y);
    }
    ctx.font = "800 32px system-ui, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(state.scores[ti]), totalX, y + 3);
  });

  // End, hammer, style, stones remaining.
  const infoX = totalX + 56;
  ctx.textAlign = "left";
  ctx.font = "800 21px system-ui, sans-serif";
  ctx.fillStyle = "#ffffff";
  const endLabel = state.phase === "matchOver" ? "Match over" : `End ${state.end} of ${state.endsTotal}`;
  ctx.fillText(endLabel, infoX, 50);
  ctx.font = "600 15.5px system-ui, sans-serif";
  ctx.fillStyle = "#b9d2de";
  const skipNote = state.mode === "ai" ? ` vs ${DIFFICULTY[state.difficulty].title}` : " · two players";
  ctx.fillText(`Hammer: ${TEAMS[state.hammer].name}${skipNote}`, infoX, 76);
  ctx.fillStyle = "#ffd65a";
  ctx.fillText(`★ Style  ${state.style[0]} – ${state.style[1]}`, infoX, 102);
  TEAMS.forEach((team, ti) => {
    const y = 40 + ti * 26;
    ctx.fillStyle = "#8fb2c4";
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.textAlign = "left";
    // Pips sit under the icon buttons, right-aligned to the panel edge.
    const pipStart = 1046;
    for (let i = 0; i < state.stonesPerEnd; i++) {
      const thrown = state.thrownCount[ti] > i;
      ctx.fillStyle = thrown ? "rgba(255,255,255,0.15)" : team.handle;
      ctx.beginPath();
      ctx.arc(pipStart + 14 + i * 27, y + 52, 10, 0, Math.PI * 2);
      ctx.fill();
      if (!thrown) {
        ctx.strokeStyle = "rgba(255,255,255,0.75)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  });
  drawIconButtons(ctx, state);
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  ctx.font = "700 25px Georgia, serif";
  const w = Math.min(980, ctx.measureText(state.banner).width + 72);
  const y = 540;
  panel(ctx, (VIEW.width - w) / 2, y, w, 56, "rgba(8,26,40,0.94)");
  ctx.strokeStyle = "rgba(255,214,90,0.55)";
  ctx.lineWidth = 1.6;
  roundRect(ctx, (VIEW.width - w) / 2, y, w, 56, 14);
  ctx.stroke();
  ctx.fillStyle = "#f6e7bd";
  ctx.textAlign = "center";
  ctx.fillText(state.banner, VIEW.width / 2, y + 37);
}

// ---- Controls bar ----------------------------------------------------------------

function drawPowerBar(ctx, state) {
  const x = 300;
  const w = 680;
  const y = 634;
  panel(ctx, x - 18, y - 16, w + 36, 76, "rgba(8,26,40,0.94)");
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.fillStyle = "#cfe2ec";
  ctx.textAlign = "left";
  ctx.fillText("WEIGHT", x, y + 4);
  const call = CALLED_SHOTS.find((c) => c.id === state.calledShot);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffd65a";
  ctx.fillText(call ? `sweet spot: ${call.name.toLowerCase()}` : "", x + w, y + 4);
  // Track with zone ticks for guard / draw / takeout weight.
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  roundRect(ctx, x, y + 14, w, 20, 10);
  ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, "#57b06a");
  grad.addColorStop(0.55, "#e9b93b");
  grad.addColorStop(1, "#e8482f");
  ctx.fillStyle = grad;
  roundRect(ctx, x, y + 14, Math.max(20, w * state.powerFrac), 20, 10);
  ctx.fill();
  if (call) {
    const [lo, hi] = call.sweet;
    const inSweet = state.powerFrac >= lo && state.powerFrac <= hi;
    ctx.fillStyle = inSweet ? "rgba(127,231,196,0.55)" : "rgba(127,231,196,0.28)";
    roundRect(ctx, x + w * lo, y + 10, w * (hi - lo), 28, 8);
    ctx.fill();
    ctx.strokeStyle = inSweet ? "#7fe7c4" : "rgba(127,231,196,0.85)";
    ctx.lineWidth = inSweet ? 3 : 2;
    roundRect(ctx, x + w * lo, y + 10, w * (hi - lo), 28, 8);
    ctx.stroke();
    ctx.fillStyle = inSweet ? "#06301f" : "rgba(6,48,31,0.92)";
    ctx.font = "800 12.5px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(inSweet ? "SWEET!" : "sweet", x + w * (lo + hi) / 2, y + 28);
  }
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillRect(x + w * state.powerFrac - 1.5, y + 36, 3, 8);
  ctx.font = "600 12px system-ui, sans-serif";
  ctx.fillStyle = "rgba(207,226,236,0.9)";
  ctx.textAlign = "center";
  for (const [frac, label] of [[0.42, "guard"], [0.52, "draw"], [0.78, "takeout"]]) {
    ctx.fillText(label, x + w * frac, y + 52);
    ctx.fillRect(x + w * frac - 1, y + 36, 2, 6);
  }
}

function drawControls(ctx, state) {
  if (state.phase === "charging") {
    drawPowerBar(ctx, state);
    return;
  }
  if (state.phase === "aim" && state.humanTurn) {
    const y = 632;
    if (state.context === "match") {
      ctx.font = "800 14px system-ui, sans-serif";
      ctx.fillStyle = "#cfe2ec";
      ctx.textAlign = "left";
      ctx.fillText("CALL IT:", 28, y + 30);
      CALLED_SHOTS.forEach((shot, i) => {
        const x = 108 + i * 138;
        const active = state.calledShot === shot.id;
        button(ctx, state, `call:${shot.id}`, x, y, 128, 52, `${i + 1} ${shot.name}`, {
          sub: shot.blurb,
          active,
          fill: active ? "rgba(200,52,32,0.96)" : "rgba(20,46,66,0.94)",
          font: "800 16.5px system-ui, sans-serif",
        });
      });
    } else {
      button(ctx, state, "challenge:retry", 28, y, 170, 52, "↻ Retry puzzle", { font: "800 16px system-ui, sans-serif" });
      button(ctx, state, "challenge:list", 210, y, 190, 52, "☰ All challenges", { font: "800 16px system-ui, sans-serif" });
      ctx.font = "600 15px system-ui, sans-serif";
      ctx.fillStyle = "#cfe2ec";
      ctx.textAlign = "left";
      ctx.fillText(state.challenge.def.goal, 420, y + 32);
    }
    // Curl selector.
    const cx = 830;
    ctx.font = "800 14px system-ui, sans-serif";
    ctx.fillStyle = "#cfe2ec";
    ctx.textAlign = "left";
    ctx.fillText("CURL:", cx, y + 30);
    [["-1", "◀ in"], ["0", "straight"], ["1", "out ▶"]].forEach(([value, label], i) => {
      const x = cx + 58 + i * 118;
      const active = state.curl === Number(value);
      button(ctx, state, `curl:${value}`, x, y, 108, 52, label, {
        active,
        fill: active ? "rgba(31,111,214,0.96)" : "rgba(20,46,66,0.94)",
        font: "800 16px system-ui, sans-serif",
      });
    });
    ctx.font = "500 13.5px system-ui, sans-serif";
    ctx.fillStyle = "rgba(207,226,236,0.92)";
    ctx.textAlign = "center";
    ctx.fillText("Aim with the mouse · hold mouse or Space to charge weight · release to throw · A/D curl · arrows fine-aim · P pause", VIEW.width / 2, 710);
  } else if (state.phase === "sliding" && state.humanTurn) {
    ctx.font = "800 19px system-ui, sans-serif";
    ctx.fillStyle = state.sweeping ? "#7fe7c4" : "rgba(230,244,250,0.95)";
    ctx.textAlign = "center";
    ctx.fillText(state.sweeping ? "SWEEPING! Ice polished — stone carries farther, curl straightens" : "Sweep! Wiggle the mouse or hold S to polish the ice", VIEW.width / 2, 700);
  } else if (state.phase === "aim" && !state.humanTurn) {
    ctx.font = "600 16px system-ui, sans-serif";
    ctx.fillStyle = "rgba(207,226,236,0.95)";
    ctx.textAlign = "center";
    ctx.fillText(`${DIFFICULTY[state.difficulty].title} is reading the ice…`, VIEW.width / 2, 700);
  }
}

// ---- Menu --------------------------------------------------------------------------

function drawMenu(ctx, state) {
  // Dim the sheet just enough for the title to own the screen.
  const dim = ctx.createLinearGradient(0, 0, 1280, 0);
  dim.addColorStop(0, "rgba(4,16,28,0.82)");
  dim.addColorStop(0.55, "rgba(4,16,28,0.55)");
  dim.addColorStop(1, "rgba(4,16,28,0.18)");
  ctx.fillStyle = dim;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.textAlign = "left";
  ctx.fillStyle = "#f6e7bd";
  ctx.font = "800 88px Georgia, serif";
  ctx.shadowColor = "rgba(53,196,232,0.65)";
  ctx.shadowBlur = 30;
  ctx.fillText("Broomweather", 52, 138);
  ctx.shadowBlur = 0;
  ctx.font = "italic 800 30px Georgia, serif";
  ctx.fillStyle = "#7fe7c4";
  ctx.fillText("A U R O R A   N I G H T S", 56, 182);
  ctx.font = "600 21px system-ui, sans-serif";
  ctx.fillStyle = "#e6f0f5";
  ctx.fillText("Call your shot. Sweep it home. Out-style the skip under the northern lights.", 56, 222);

  // Format + opponent selectors, then one huge start button.
  ctx.font = "800 14px system-ui, sans-serif";
  ctx.fillStyle = "#8fb2c4";
  ctx.fillText("MATCH LENGTH", 56, 262);
  Object.values(FORMATS).forEach((format, i) => {
    button(ctx, state, `format:${format.id}`, 56 + i * 196, 274, 184, 54, format.label, {
      sub: format.blurb,
      active: state.menuFormat === format.id,
      fill: state.menuFormat === format.id ? "rgba(31,111,214,0.96)" : "rgba(18,42,62,0.94)",
      font: "800 17px system-ui, sans-serif",
    });
  });
  ctx.fillStyle = "#8fb2c4";
  ctx.textAlign = "left";
  ctx.fillText("OPPONENT", 56, 362);
  const opponents = [
    ["club", "Pippa", "Club · patient"],
    ["skip", "Soren", "Skip · precise"],
    ["champion", "Vera", "Champion · ruthless"],
    ["2p", "Two players", "one mouse"],
  ];
  opponents.forEach(([id, name, sub], i) => {
    const active = state.menuOpponent === id;
    button(ctx, state, `opponent:${id}`, 56 + i * 148, 374, 138, 54, name, {
      sub,
      active,
      fill: active ? "rgba(200,52,32,0.96)" : "rgba(18,42,62,0.94)",
      font: "800 16.5px system-ui, sans-serif",
    });
  });

  const format = FORMATS[state.menuFormat];
  const oppLabel = state.menuOpponent === "2p" ? "two players" : `vs ${DIFFICULTY[state.menuOpponent].skipName}`;
  button(ctx, state, "start", 56, 448, 584, 84,
    state.menuFormat === "quick" ? "▶  QUICK MATCH" : `▶  START ${format.label.toUpperCase()}`,
    {
      sub: `${format.ends} ends · 4 stones a side · ${oppLabel} · first stone in seconds`,
      fill: "rgba(214,60,36,0.98)",
      glow: "rgba(232,72,47,0.8)",
      font: "800 34px system-ui, sans-serif",
      radius: 18,
    });

  button(ctx, state, "goto:challenges", 56, 548, 286, 62, "◆ 8 Puzzle Challenges", {
    sub: `${state.progress.career.challengeStars} / 24 stars earned`,
    fill: "rgba(88,52,140,0.96)",
    font: "800 18px system-ui, sans-serif",
  });
  button(ctx, state, "goto:feats", 354, 548, 286, 62, "★ Feats & Career", {
    sub: `${featsUnlockedCount(state.progress)} / ${FEATS.length} feats unlocked`,
    fill: "rgba(140,96,16,0.96)",
    font: "800 18px system-ui, sans-serif",
  });
  button(ctx, state, "goto:help", 56, 622, 286, 52, "How to play (3 steps)", {
    font: "700 16px system-ui, sans-serif",
  });
  const career = state.progress.career;
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.fillStyle = "rgba(220,240,250,0.92)";
  ctx.textAlign = "left";
  ctx.fillText(
    career.matches > 0
      ? `Career: ${career.wins}W / ${career.matches} matches · ${career.calledMade} called shots made · best end ${career.bestEnd}`
      : "New skip? Quick Match teaches you as you throw.",
    354, 654,
  );

  // Feature card on the right, over the glowing house.
  panel(ctx, 902, 238, 330, 252, "rgba(8,26,40,0.88)");
  ctx.fillStyle = "#ffd65a";
  ctx.font = "800 18px system-ui, sans-serif";
  ctx.fillText("ON THE ICE TONIGHT", 926, 272);
  ctx.font = "600 16.5px system-ui, sans-serif";
  ctx.fillStyle = "#e6f0f5";
  const features = [
    "5 called shots for style points",
    "8 puzzle challenges, 24 stars",
    "18 feats + lifetime career stats",
    "3 AI skips with personalities",
    "2 / 4 / 8-end matches + 2-player",
    "Aim preview, sweet-spot weight",
    "Sweeping, curl, real collisions",
    "Generative aurora music + SFX",
  ];
  features.forEach((line, i) => {
    ctx.fillStyle = "#7fe7c4";
    ctx.fillText("◆", 926, 304 + i * 24);
    ctx.fillStyle = "#e6f0f5";
    ctx.fillText(line, 950, 304 + i * 24);
  });
}

// Demo stones gliding behind the menu so the first screen is alive.
function drawMenuDemoStones(ctx, state) {
  const lanes = [
    { team: 0, speed: 0.055, offset: 0, y: 11.5 },
    { team: 1, speed: 0.042, offset: 0.55, y: 19.5 },
  ];
  for (const lane of lanes) {
    const t = (state.time * lane.speed + lane.offset) % 1;
    const x = 14 + t * 76;
    const y = lane.y + Math.sin(t * 9) * 1.6;
    // Fading trail of dots behind the demo stone.
    for (let i = 1; i <= 9; i++) {
      const bx = x - i * 1.7;
      if (bx < 12) break;
      const p = toPx(bx, lane.y + Math.sin((t - i * 0.012) * 9) * 1.6);
      ctx.fillStyle = `rgba(255,255,255,${0.34 - i * 0.035})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7 - i * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    drawStone(ctx, { team: lane.team, x, y, angle: state.time * 0.8 + lane.offset * 6 });
  }
}

// ---- Challenge & feats screens -------------------------------------------------------

function drawChallenges(ctx, state) {
  ctx.fillStyle = "rgba(4,16,28,0.78)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = "left";
  ctx.fillStyle = "#f6e7bd";
  ctx.font = "800 46px Georgia, serif";
  ctx.fillText("Puzzle Challenges", 52, 84);
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillStyle = "#b9d2de";
  ctx.fillText("Eight set-piece sheets. Solve them with real shots — curl, sweep and collide your way to three stars.", 54, 116);
  ctx.fillStyle = "#ffd65a";
  ctx.font = "800 20px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`★ ${state.progress.career.challengeStars} / 24`, 1228, 84);

  CHALLENGES.forEach((challenge, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = 52 + col * 300;
    const y = 146 + row * 216;
    const stars = state.progress.challengeStars[challenge.id] ?? 0;
    panel(ctx, x, y, 284, 196, stars > 0 ? "rgba(24,58,44,0.95)" : "rgba(14,36,54,0.95)");
    ctx.textAlign = "left";
    ctx.fillStyle = "#8fb2c4";
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.fillText(`CHALLENGE ${i + 1} · ${challenge.throws} STONE${challenge.throws > 1 ? "S" : ""}`, x + 18, y + 32);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 23px Georgia, serif";
    ctx.fillText(challenge.name, x + 18, y + 64);
    ctx.font = "600 15.5px system-ui, sans-serif";
    ctx.fillStyle = "#ffd65a";
    wrapText(ctx, challenge.goal, x + 18, y + 92, 248, 20);
    ctx.font = "500 13.5px system-ui, sans-serif";
    ctx.fillStyle = "#b9d2de";
    wrapText(ctx, challenge.detail, x + 18, y + 134, 248, 18);
    ctx.fillStyle = stars > 0 ? "#ffd65a" : "rgba(185,210,222,0.6)";
    ctx.font = "800 21px system-ui, sans-serif";
    ctx.fillText(starsText(stars), x + 18, y + 178);
    button(ctx, state, `challenge:${i}`, x + 150, y + 146, 116, 38, stars > 0 ? "Replay" : "▶ Play", {
      fill: "rgba(88,52,140,0.96)",
      font: "800 15.5px system-ui, sans-serif",
    });
  });

  button(ctx, state, "goto:menu", 52, 592, 220, 56, "← Back to menu", { font: "800 17px system-ui, sans-serif" });
  button(ctx, state, "goto:feats", 288, 592, 260, 56, "★ Feats & Career", {
    fill: "rgba(140,96,16,0.96)",
    font: "800 17px system-ui, sans-serif",
  });
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.fillStyle = "rgba(220,240,250,0.9)";
  ctx.textAlign = "left";
  ctx.fillText("Stars reward precision and unused stones. Progress saves on this device.", 576, 626);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

function drawFeats(ctx, state) {
  ctx.fillStyle = "rgba(4,16,28,0.82)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const career = state.progress.career;
  ctx.textAlign = "left";
  ctx.fillStyle = "#f6e7bd";
  ctx.font = "800 46px Georgia, serif";
  ctx.fillText("Feats & Career", 52, 80);
  ctx.font = "600 17px system-ui, sans-serif";
  ctx.fillStyle = "#b9d2de";
  ctx.fillText(`${featsUnlockedCount(state.progress)} of ${FEATS.length} feats unlocked — every one earned with a real stone.`, 54, 110);

  // Career stat chips.
  const calledPct = career.calledTried > 0 ? Math.round((career.calledMade / career.calledTried) * 100) : 0;
  const chips = [
    [`${career.matches}`, "matches"],
    [`${career.wins}`, "wins"],
    [`${career.stones}`, "stones thrown"],
    [`${calledPct}%`, "called shots made"],
    [`${career.takeouts}`, "counters removed"],
    [`${career.bestEnd}`, "best end"],
    [`${career.challengeStars}/24`, "challenge stars"],
  ];
  chips.forEach(([value, label], i) => {
    const x = 52 + i * 170;
    panel(ctx, x, 128, 158, 66, "rgba(14,36,54,0.95)");
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 27px system-ui, sans-serif";
    ctx.fillText(value, x + 79, 162);
    ctx.fillStyle = "#8fb2c4";
    ctx.font = "600 12.5px system-ui, sans-serif";
    ctx.fillText(label, x + 79, 184);
  });

  FEATS.forEach((feat, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 52 + col * 400;
    const y = 212 + row * 68;
    const prog = featProgress(state.progress, feat);
    panel(ctx, x, y, 384, 58, prog.done ? "rgba(58,44,10,0.96)" : "rgba(14,36,54,0.92)");
    ctx.textAlign = "left";
    ctx.fillStyle = prog.done ? "#ffd65a" : "rgba(185,210,222,0.55)";
    ctx.font = "800 24px system-ui, sans-serif";
    ctx.fillText(prog.done ? "★" : "☆", x + 16, y + 38);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 17px system-ui, sans-serif";
    ctx.fillText(feat.name, x + 52, y + 26);
    ctx.font = "500 13.5px system-ui, sans-serif";
    ctx.fillStyle = "#b9d2de";
    ctx.fillText(feat.blurb, x + 52, y + 46);
    ctx.textAlign = "right";
    ctx.fillStyle = prog.done ? "#ffd65a" : "#8fb2c4";
    ctx.font = "800 16px system-ui, sans-serif";
    ctx.fillText(prog.done ? "DONE" : `${prog.value} / ${prog.goal}`, x + 366, y + 36);
  });

  button(ctx, state, "goto:menu", 52, 634, 220, 54, "← Back to menu", { font: "800 17px system-ui, sans-serif" });
  button(ctx, state, "goto:challenges", 288, 634, 260, 54, "◆ Puzzle Challenges", {
    fill: "rgba(88,52,140,0.96)",
    font: "800 17px system-ui, sans-serif",
  });
}

// ---- Settlement, pause, tutorial -------------------------------------------------------

function drawMatchOver(ctx, state) {
  ctx.fillStyle = "rgba(4,16,28,0.62)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 720;
  const h = 500;
  const x = (VIEW.width - w) / 2;
  const y = 118;
  panel(ctx, x, y, w, h, "rgba(10,28,44,0.97)");
  ctx.textAlign = "center";
  const winner = state.winner;
  const playerWon = state.mode !== "2p" && winner === 0;
  ctx.fillStyle = "#ffd65a";
  ctx.font = "800 20px system-ui, sans-serif";
  ctx.fillText(state.mode === "2p" ? "FULL TIME" : playerWon ? "★ VICTORY UNDER THE AURORA ★" : "FULL TIME", VIEW.width / 2, y + 48);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 52px Georgia, serif";
  ctx.fillText(winner === -1 ? "An honourable draw" : `${TEAMS[winner].name} take the match`, VIEW.width / 2, y + 104);
  ctx.font = "800 40px system-ui, sans-serif";
  ctx.fillStyle = TEAMS[0].handle;
  ctx.fillText(`Ember ${state.scores[0]}`, VIEW.width / 2 - 150, y + 162);
  ctx.fillStyle = "#8fb2c4";
  ctx.fillText("—", VIEW.width / 2, y + 162);
  ctx.fillStyle = TEAMS[1].handle;
  ctx.fillText(`${state.scores[1]} Fjord`, VIEW.width / 2 + 150, y + 162);
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillStyle = "#ffd65a";
  ctx.fillText(`★ Style points ${state.style[0]} – ${state.style[1]}`, VIEW.width / 2, y + 196);

  // End-by-end breakdown.
  const colW = Math.min(64, 560 / Math.max(1, state.endScores.length));
  const x0 = VIEW.width / 2 - (colW * state.endScores.length) / 2;
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.fillStyle = "#8fb2c4";
  state.endScores.forEach((_, e) => ctx.fillText(`E${e + 1}`, x0 + e * colW + colW / 2, y + 234));
  TEAMS.forEach((team, ti) => {
    const ry = y + 266 + ti * 36;
    ctx.textAlign = "right";
    ctx.fillStyle = team.handle;
    ctx.font = "800 17px system-ui, sans-serif";
    ctx.fillText(team.name, x0 - 16, ry);
    ctx.textAlign = "center";
    ctx.fillStyle = "#e6f0f5";
    state.endScores.forEach((scored, e) => {
      ctx.fillText(String(scored?.[ti] ?? 0), x0 + e * colW + colW / 2, ry);
    });
  });

  if (state.featsThisMatch?.length > 0) {
    ctx.fillStyle = "#ffd65a";
    ctx.font = "700 16.5px system-ui, sans-serif";
    ctx.fillText(`Feats unlocked: ${state.featsThisMatch.join(" · ")}`, VIEW.width / 2, y + 362);
  }
  button(ctx, state, "rematch", VIEW.width / 2 - 330, y + 378, 310, 62, "↻ Rematch", {
    fill: "rgba(214,60,36,0.98)",
    glow: "rgba(232,72,47,0.7)",
    font: "800 22px system-ui, sans-serif",
  });
  button(ctx, state, "goto:challenges", VIEW.width / 2 - 4, y + 378, 310, 62, "◆ Puzzle Challenges", {
    fill: "rgba(88,52,140,0.96)",
    font: "800 20px system-ui, sans-serif",
  });
  button(ctx, state, "goto:menu", VIEW.width / 2 - 150, y + 450, 300, 42, "Back to menu", {
    font: "700 16px system-ui, sans-serif",
  });
}

function drawChallengeOver(ctx, state) {
  const ch = state.challenge;
  if (!ch?.result) return;
  ctx.fillStyle = "rgba(4,16,28,0.55)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 640;
  const h = 400;
  const x = (VIEW.width - w) / 2;
  const y = 150;
  panel(ctx, x, y, w, h, "rgba(10,28,44,0.97)");
  ctx.textAlign = "center";
  ctx.fillStyle = "#8fb2c4";
  ctx.font = "800 16px system-ui, sans-serif";
  ctx.fillText(`CHALLENGE ${ch.index + 1} — ${ch.def.name.toUpperCase()}`, VIEW.width / 2, y + 48);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 44px Georgia, serif";
  ctx.fillText(ch.result.success ? "Solved!" : "The ice wins this one", VIEW.width / 2, y + 102);
  ctx.font = "800 54px system-ui, sans-serif";
  ctx.fillStyle = "#ffd65a";
  ctx.fillText(starsText(ch.result.stars), VIEW.width / 2, y + 168);
  ctx.font = "600 19px system-ui, sans-serif";
  ctx.fillStyle = "#e6f0f5";
  ctx.fillText(ch.result.message, VIEW.width / 2, y + 210);
  ctx.font = "500 15.5px system-ui, sans-serif";
  ctx.fillStyle = "#b9d2de";
  ctx.fillText(
    ch.result.success
      ? `Best on this puzzle: ${starsText(state.progress.challengeStars[ch.def.id] ?? 0)} · ${state.progress.career.challengeStars} / 24 stars total`
      : ch.def.detail,
    VIEW.width / 2, y + 242,
  );
  const hasNext = ch.index + 1 < CHALLENGES.length;
  button(ctx, state, "challenge:retry", VIEW.width / 2 - 292, y + 272, 272, 60, "↻ Try again", {
    fill: "rgba(214,60,36,0.98)",
    font: "800 20px system-ui, sans-serif",
  });
  if (hasNext) {
    button(ctx, state, "challenge:next", VIEW.width / 2 + 20, y + 272, 272, 60, "Next puzzle ▶", {
      fill: "rgba(88,52,140,0.96)",
      font: "800 20px system-ui, sans-serif",
    });
  } else {
    button(ctx, state, "challenge:list", VIEW.width / 2 + 20, y + 272, 272, 60, "All challenges", {
      fill: "rgba(88,52,140,0.96)",
      font: "800 20px system-ui, sans-serif",
    });
  }
  button(ctx, state, "challenge:list", VIEW.width / 2 - 292, y + 344, 272, 42, "☰ All challenges", {
    font: "700 15.5px system-ui, sans-serif",
  });
  button(ctx, state, "goto:menu", VIEW.width / 2 + 20, y + 344, 272, 42, "Back to menu", {
    font: "700 15.5px system-ui, sans-serif",
  });
}

function drawPause(ctx, state) {
  ctx.fillStyle = "rgba(4,16,28,0.66)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 460;
  const h = 430;
  const x = (VIEW.width - w) / 2;
  const y = 140;
  panel(ctx, x, y, w, h, "rgba(10,28,44,0.97)");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 42px Georgia, serif";
  ctx.fillText("Paused", VIEW.width / 2, y + 66);
  ctx.font = "500 16px system-ui, sans-serif";
  ctx.fillStyle = "#b9d2de";
  ctx.fillText("The aurora waits for no skip. Well, just this once.", VIEW.width / 2, y + 98);
  const items = [
    ["resume", "▶ Resume"],
    ["restart", "↻ Restart"],
    ["sound", state.progress.soundOn ? "♪ Sound: on" : "♪ Sound: off"],
    ["music", state.progress.musicOn ? "♫ Music: on" : "♫ Music: off"],
    ["menu", "☰ Quit to menu"],
  ];
  items.forEach(([id, label], i) => {
    button(ctx, state, id, VIEW.width / 2 - 170, y + 126 + i * 58, 340, 48, label, {
      fill: i === 0 ? "rgba(214,60,36,0.98)" : "rgba(24,54,78,0.95)",
      font: "800 18px system-ui, sans-serif",
    });
  });
}

function drawTutorial(ctx, state) {
  if (!state.tutorial) return;
  ctx.fillStyle = "rgba(4,16,28,0.55)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 760;
  const h = 392;
  const x = (VIEW.width - w) / 2;
  const y = 150;
  panel(ctx, x, y, w, h, "rgba(10,28,44,0.98)");
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e7bd";
  ctx.font = "800 38px Georgia, serif";
  ctx.fillText("Curling in three steps", VIEW.width / 2, y + 60);
  const steps = [
    ["1 · AIM & CALL", "Move the mouse — the dotted line previews the curl and the ring shows where you'll stop. Call draw, guard, takeout, freeze or raise for a style point."],
    ["2 · CHARGE & THROW", "Hold mouse or Space to charge the weight, release inside the green sweet spot to throw. A / D set the curl."],
    ["3 · SWEEP IT HOME", "While your stone slides, wiggle the mouse or hold S. Sweeping carries it farther and straightens its line. Closest to the button scores."],
  ];
  steps.forEach(([title, body], i) => {
    const sy = y + 104 + i * 72;
    ctx.textAlign = "left";
    ctx.fillStyle = "#7fe7c4";
    ctx.font = "800 18px system-ui, sans-serif";
    ctx.fillText(title, x + 44, sy);
    ctx.fillStyle = "#e6f0f5";
    ctx.font = "500 16px system-ui, sans-serif";
    wrapText(ctx, body, x + 44, sy + 26, w - 88, 21);
  });
  button(ctx, state, "tutorial:done", VIEW.width / 2 - 190, y + h - 72, 380, 56, "▶ Got it — throw!", {
    fill: "rgba(214,60,36,0.98)",
    glow: "rgba(232,72,47,0.7)",
    font: "800 21px system-ui, sans-serif",
  });
}

// ---- Frame -----------------------------------------------------------------------------

export function render(ctx, state) {
  state_time = state.time;
  state.buttons = [];
  drawSky(ctx, state);
  drawSheet(ctx, state);
  drawBrushTrail(ctx, state.trail);
  if (state.phase === "aim" || state.phase === "charging") drawAim(ctx, state);

  const counting = new Set((state.counting ?? []).map((s) => s.id));
  for (const s of state.stones) {
    if (!s.removed) {
      drawStone(ctx, s, { counting: counting.has(s.id), target: Boolean(s.challengeTarget) });
    }
  }
  if (state.aimStone && (state.phase === "aim" || state.phase === "charging")) {
    drawStone(ctx, state.aimStone);
  }
  if (state.phase === "menu") drawMenuDemoStones(ctx, state);

  // Sweepers flank the thrown stone while it slides.
  const thrown = state.stones.find((s) => s.id === state.thrownId && !s.removed);
  if (thrown && thrown.moving) {
    drawSweeper(ctx, thrown.x + 2.6, thrown.y - 3.4, thrown.team, state.time, false);
    drawSweeper(ctx, thrown.x + 2.6, thrown.y + 3.4, thrown.team, state.time + 0.4, false);
  }

  // Shot-stone callout with its distance to the button.
  const live = state.stones.filter((s) => !s.removed);
  const inHouseStones = live
    .filter((s) => distToButton(s) <= RINK.rings[0] + RINK.stoneR)
    .sort((a, b) => distToButton(a) - distToButton(b));
  if (inHouseStones.length > 0 && !["menu", "challenges", "feats"].includes(state.phase)) {
    const shot = inHouseStones[0];
    const p = toPx(shot.x, shot.y);
    ctx.font = "800 14.5px system-ui, sans-serif";
    ctx.textAlign = "center";
    const label = `SHOT: ${TEAMS[shot.team].name} · ${distToButton(shot).toFixed(1)} to button`;
    const w = ctx.measureText(label).width + 24;
    panel(ctx, p.x - w / 2, p.y - 58, w, 30, "rgba(10,30,46,0.9)");
    ctx.fillStyle = "#ffd65a";
    ctx.fillText(label, p.x, p.y - 38);
  }

  drawEffects(ctx, state);
  if (!["menu", "challenges", "feats"].includes(state.phase)) {
    drawHud(ctx, state);
    drawBanner(ctx, state);
    drawControls(ctx, state);
  }
  if (state.phase === "menu") drawMenu(ctx, state);
  if (state.phase === "challenges") drawChallenges(ctx, state);
  if (state.phase === "feats") drawFeats(ctx, state);
  if (state.phase === "matchOver") drawMatchOver(ctx, state);
  if (state.phase === "challengeOver") drawChallengeOver(ctx, state);
  drawTutorial(ctx, state);
  if (state.paused) drawPause(ctx, state);
  drawConfetti(ctx, state);
  drawToasts(ctx, state);
  drawSnowfall(ctx, state);
}
