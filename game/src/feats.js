// Feats and career record: eighteen achievements and a lifetime stat
// line, persisted in localStorage. Feats are judged from real game
// events (throws, called shots, ends, challenge stars); unlocking one
// queues a toast for the HUD and a chime for the ears.

const STORAGE_KEY = "broomweather.aurora.v1";

// Each feat reads one career counter (or a one-off flag) against a goal.
export const FEATS = [
  { id: "first-delivery", name: "First Delivery", blurb: "Throw your first stone", stat: "stones", goal: 1 },
  { id: "called-it", name: "Called It", blurb: "Make a called shot", stat: "calledMade", goal: 1 },
  { id: "style-merchant", name: "Style Merchant", blurb: "Make 8 called shots", stat: "calledMade", goal: 8 },
  { id: "button-hunter", name: "Button Hunter", blurb: "Stop within a stone of the button", stat: "buttonDraws", goal: 1 },
  { id: "dead-centre", name: "Dead Centre", blurb: "Cover the button itself", stat: "deadCentre", goal: 1 },
  { id: "takeout-artist", name: "Takeout Artist", blurb: "Remove 3 opposing counters", stat: "takeouts", goal: 3 },
  { id: "demolition", name: "Demolition", blurb: "Remove 2 counters with one stone", stat: "doubleRemovals", goal: 1 },
  { id: "freeze-frame", name: "Freeze Frame", blurb: "Make a called freeze", stat: "freezes", goal: 1 },
  { id: "raising-house", name: "Raising the House", blurb: "Make a called raise", stat: "raises", goal: 1 },
  { id: "guard-duty", name: "Guard Duty", blurb: "Make 3 called guards", stat: "guards", goal: 3 },
  { id: "broom-power", name: "Broom Power", blurb: "Sweep 10 of your stones home", stat: "sweptThrows", goal: 10 },
  { id: "end-winner", name: "End Winner", blurb: "Win an end", stat: "endsWon", goal: 1 },
  { id: "big-end", name: "Big End", blurb: "Score 3 or more in one end", stat: "bigEnds", goal: 1 },
  { id: "match-winner", name: "Match Winner", blurb: "Beat an AI skip", stat: "wins", goal: 1 },
  { id: "champion-slayer", name: "Champion Slayer", blurb: "Beat Vera the Viper", stat: "championWins", goal: 1 },
  { id: "puzzle-solver", name: "Puzzle Solver", blurb: "Solve 4 challenges", stat: "challengesSolved", goal: 4 },
  { id: "star-collector", name: "Star Collector", blurb: "Earn 12 challenge stars", stat: "challengeStars", goal: 12 },
  { id: "marathon", name: "Marathon Skip", blurb: "Play 5 matches", stat: "matches", goal: 5 },
];

export function freshCareer() {
  return {
    stones: 0, calledMade: 0, calledTried: 0, takeouts: 0,
    doubleRemovals: 0, freezes: 0, raises: 0, guards: 0,
    sweptThrows: 0, buttonDraws: 0, deadCentre: 0,
    endsWon: 0, bigEnds: 0, bestEnd: 0,
    matches: 0, wins: 0, championWins: 0,
    challengesSolved: 0, challengeStars: 0,
  };
}

export function freshProgress() {
  return {
    career: freshCareer(),
    featsUnlocked: {},       // feat id -> true
    challengeStars: {},      // challenge id -> best stars (0-3)
    tutorialSeen: false,
    musicOn: true,
    soundOn: true,
  };
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshProgress();
    const parsed = JSON.parse(raw);
    const base = freshProgress();
    return {
      ...base,
      ...parsed,
      career: { ...base.career, ...(parsed.career ?? {}) },
      featsUnlocked: parsed.featsUnlocked ?? {},
      challengeStars: parsed.challengeStars ?? {},
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Private mode or a full store: the game simply forgets between visits.
  }
}

// Recompute derived challenge counters from the star table so the feats
// above stay honest after any challenge result.
export function syncChallengeCareer(progress) {
  const stars = Object.values(progress.challengeStars);
  progress.career.challengesSolved = stars.filter((s) => s > 0).length;
  progress.career.challengeStars = stars.reduce((a, b) => a + b, 0);
}

// Check every feat against the career record; returns the feats unlocked
// by this call (usually zero or one) so the caller can celebrate them.
export function checkFeats(progress) {
  const newly = [];
  for (const feat of FEATS) {
    if (progress.featsUnlocked[feat.id]) continue;
    if ((progress.career[feat.stat] ?? 0) >= feat.goal) {
      progress.featsUnlocked[feat.id] = true;
      newly.push(feat);
    }
  }
  if (newly.length > 0) saveProgress(progress);
  return newly;
}

export function featProgress(progress, feat) {
  const value = Math.min(feat.goal, progress.career[feat.stat] ?? 0);
  return { value, goal: feat.goal, done: Boolean(progress.featsUnlocked[feat.id]) };
}

export function featsUnlockedCount(progress) {
  return FEATS.filter((f) => progress.featsUnlocked[f.id]).length;
}
