// Puzzle challenges: eight set-piece sheets, each a small curling problem
// with a throw budget and a 1-3 star rating. Setups place real stones and
// goals are judged on the real physics result, so a solution is a shot
// the player actually made — sweeping, curl and collisions included.

import { RINK } from "./config.js";
import { distToButton, inHouse, scoreEnd } from "./physics.js";

// setup entries: { team, x, y, target? } — team 0 is the player (Ember),
// team 1 stones are the problem. `target` marks the stone a goal refers to.
export const CHALLENGES = [
  {
    id: "button",
    name: "Button, Please",
    goal: "Draw one stone onto the button",
    detail: "Stop within a stone's width of dead centre.",
    throws: 1,
    setup: [],
    kind: "button",
    par: 2.3,
  },
  {
    id: "corner",
    name: "Corner Pocket",
    goal: "Park your stone in the marked pocket",
    detail: "The glowing ring is the target — curl it in.",
    throws: 1,
    setup: [{ team: 1, x: 84.2, y: 15.2 }],
    kind: "spot",
    spot: { x: 87.6, y: 10.9, r: 2.1 },
  },
  {
    id: "takeout",
    name: "The Takeout",
    goal: "Remove the marked Fjord counter",
    detail: "Hit it hard enough to leave the house entirely.",
    throws: 1,
    setup: [
      { team: 1, x: 83.4, y: 14.6, target: true },
      { team: 0, x: 88.6, y: 18.4 },
    ],
    kind: "removeTarget",
  },
  {
    id: "thread",
    name: "Thread the Guard",
    goal: "Draw past the guards and sit shot",
    detail: "Two Fjord guards, one counter. Slip between them.",
    throws: 1,
    setup: [
      { team: 1, x: 73.5, y: 11.6 },
      { team: 1, x: 73.5, y: 18.4 },
      { team: 1, x: 86.8, y: 16.8 },
    ],
    kind: "sitShot",
  },
  {
    id: "freeze",
    name: "Freeze Frame",
    goal: "Freeze onto your own counter",
    detail: "Come to rest touching the marked Ember stone.",
    throws: 1,
    setup: [
      { team: 0, x: 82.6, y: 13.8, target: true },
      { team: 1, x: 87.9, y: 17.6 },
    ],
    kind: "freezeTarget",
  },
  {
    id: "double",
    name: "Double Trouble",
    goal: "Finish counting two",
    detail: "Two stones, one Fjord counter to beat.",
    throws: 2,
    setup: [{ team: 1, x: 85.9, y: 16.6 }],
    kind: "countTwo",
  },
  {
    id: "clear",
    name: "Clear the House",
    goal: "No Fjord stone left in the house",
    detail: "Two counters, two stones, no mercy.",
    throws: 2,
    setup: [
      { team: 1, x: 82.9, y: 13.9 },
      { team: 1, x: 86.4, y: 17.2 },
      { team: 1, x: 72.8, y: 15.0 },
    ],
    kind: "clearHouse",
  },
  {
    id: "raise",
    name: "The Raise",
    goal: "Raise your guard into the house",
    detail: "Strike the marked Ember stone and promote it in.",
    throws: 1,
    setup: [
      { team: 0, x: 75.8, y: 15.0, target: true },
      { team: 1, x: 85.6, y: 13.4 },
    ],
    kind: "raiseTarget",
  },
];

function targetStone(challenge, stones) {
  return stones.find((s) => s.challengeTarget);
}

// Judge a challenge after a throw settles. Returns { success, stars,
// message } — stars reward precision and unused throws.
export function judgeChallenge(challenge, stones, thrown, throwsUsed) {
  const spare = Math.max(0, challenge.throws - throwsUsed);
  const live = stones.filter((s) => !s.removed);
  let success = false;
  let precision = 0; // 0..1, how cleanly the goal was met
  let message = "Not quite — the sheet keeps its secret.";

  switch (challenge.kind) {
    case "button": {
      if (thrown && !thrown.removed) {
        const d = distToButton(thrown);
        success = d <= challenge.par;
        precision = Math.max(0, 1 - d / challenge.par);
        message = success
          ? `Dead weight — ${d.toFixed(1)} from the button.`
          : `${d.toFixed(1)} from the button; you needed ${challenge.par}.`;
      } else if (thrown?.removed) {
        message = "Through the house — too much weight.";
      }
      break;
    }
    case "spot": {
      if (thrown && !thrown.removed) {
        const d = Math.hypot(thrown.x - challenge.spot.x, thrown.y - challenge.spot.y);
        success = d <= challenge.spot.r;
        precision = Math.max(0, 1 - d / challenge.spot.r);
        message = success ? "Parked in the pocket." : "Missed the pocket.";
      } else if (thrown?.removed) {
        message = "Through the house — too much weight.";
      }
      break;
    }
    case "removeTarget": {
      const t = targetStone(challenge, stones);
      success = !t || t.removed || !inHouse(t);
      precision = thrown && !thrown.removed && inHouse(thrown) ? 1 : 0.4;
      message = success
        ? (precision === 1 ? "Hit and stay — textbook." : "Removed, at a price.")
        : "The counter still counts.";
      break;
    }
    case "sitShot": {
      const result = scoreEnd(live);
      success = Boolean(thrown && !thrown.removed && inHouse(thrown) && result.team === 0);
      precision = thrown ? Math.max(0, 1 - distToButton(thrown) / 6) : 0;
      message = success ? "Threaded it — you sit shot." : "The guards did their job.";
      break;
    }
    case "freezeTarget": {
      const t = targetStone(challenge, stones);
      if (thrown && t && !thrown.removed && !t.removed) {
        const gap = Math.hypot(thrown.x - t.x, thrown.y - t.y) - RINK.stoneR * 2;
        success = inHouse(thrown) && gap <= 0.55;
        precision = Math.max(0, 1 - Math.max(0, gap) / 0.55);
        message = success ? "Frozen solid, stone to stone." : "Close, but not touching.";
      }
      break;
    }
    case "countTwo": {
      const result = scoreEnd(live);
      success = result.team === 0 && result.points >= 2;
      precision = result.points >= 3 ? 1 : 0.6;
      message = success ? `Counting ${result.points}.` : "You need two counting stones.";
      break;
    }
    case "clearHouse": {
      const left = live.filter((s) => s.team === 1 && inHouse(s)).length;
      success = left === 0;
      precision = live.some((s) => s.team === 0 && inHouse(s)) ? 1 : 0.5;
      message = success ? "House cleared, aurora approved." : `${left} Fjord stone(s) still counting.`;
      break;
    }
    case "raiseTarget": {
      const t = targetStone(challenge, stones);
      success = Boolean(t && !t.removed && inHouse(t));
      precision = t ? Math.max(0, 1 - distToButton(t) / 6.4) : 0;
      message = success ? "Raised and counting." : "The guard stayed a guard.";
      break;
    }
    default:
      break;
  }

  let stars = 0;
  if (success) {
    stars = 1 + (precision >= 0.55 ? 1 : 0) + (spare > 0 || precision >= 0.85 ? 1 : 0);
    stars = Math.min(3, stars);
  }
  return { success, stars, message };
}
