// Broomweather: Aurora Nights — rink geometry, match formats, called
// shots, AI skip personalities and tuning, in rink units (roughly
// half-metres). The sheet runs left to right: hack at the left, the
// house at the right, floodlit under a polar sky.

export const VIEW = { width: 1280, height: 720 };

export const RINK = {
  left: 4,            // back of the sheet behind the hack
  right: 100,         // back line area
  top: 0,
  bottom: 30,
  hackX: 12,
  hogNearX: 27,       // a stone must be released before here (flavour only)
  hogFarX: 66,        // a stone that stops short of here is removed
  teeX: 84,           // centre of the house
  centreY: 15,
  backLineX: 93,
  rings: [6.4, 4.3, 2.2, 0.85],
  stoneR: 0.92,
};

export const TEAMS = [
  { id: 0, name: "Ember", short: "EMB", handle: "#e8482f", handleDark: "#8f2718", cloth: "#c23a26", glow: "rgba(232,72,47,0.55)" },
  { id: 1, name: "Fjord", short: "FJO", handle: "#f2c230", handleDark: "#9a7414", cloth: "#1f6f8b", glow: "rgba(242,194,48,0.55)" },
];

// Match formats. Quick is the default: two ends, first stone in seconds.
// Classic keeps the original four ends; Championship stretches to eight.
export const FORMATS = {
  quick: { id: "quick", label: "Quick Match", ends: 2, stonesPerEnd: 4, blurb: "2 ends · ~3 minutes" },
  classic: { id: "classic", label: "Classic", ends: 4, stonesPerEnd: 4, blurb: "4 ends · the club game" },
  championship: { id: "championship", label: "Championship", ends: 8, stonesPerEnd: 4, blurb: "8 ends · full distance" },
};

export const MATCH = { ends: 4, stonesPerEnd: 4, throwSeconds: 0 };

// Physics tuning. Speeds are rink units per second.
export const ICE = {
  friction: 2.05,          // constant deceleration on unswept ice
  sweptFriction: 1.55,     // while the sweepers work
  curlAccel: 0.15,         // lateral acceleration at full curl, scaled by speed
  sweptCurlFactor: 0.45,   // sweeping straightens the stone
  restitution: 0.94,       // stone-on-stone bounciness
  stopSpeed: 0.22,
  minPower: 7,
  maxPower: 27,
  // A draw to the button from the hack needs about this speed on clean ice.
  drawSpeed: 17.4,
};

// Five called shots. Call it before you throw, make it for a style point.
// `sweet` is the power-bar sweet spot (fraction of full weight) shown to
// the player while charging.
export const CALLED_SHOTS = [
  { id: "draw", name: "Draw", blurb: "into the house", sweet: [0.46, 0.58] },
  { id: "guard", name: "Guard", blurb: "front guard", sweet: [0.35, 0.49] },
  { id: "takeout", name: "Takeout", blurb: "knock one out", sweet: [0.67, 0.88] },
  { id: "freeze", name: "Freeze", blurb: "touch a counter", sweet: [0.45, 0.57] },
  { id: "raise", name: "Raise", blurb: "promote your own", sweet: [0.53, 0.68] },
];

// Three AI skips, each a personality as well as a difficulty: Pippa hides
// behind guards, Soren plays the percentages, Vera hunts takeouts.
export const DIFFICULTY = {
  club: {
    label: "Club", skipName: "Pippa", title: "Pippa the Patient",
    blurb: "guard-first, gentle hands",
    aimNoise: 0.016, powerNoise: 0.045, candidates: 90,
    aggression: 0.2, guardBias: 0.9, drawBias: 0.3,
  },
  skip: {
    label: "Skip", skipName: "Soren", title: "Soren the Surgeon",
    blurb: "precise draws, cold maths",
    aimNoise: 0.008, powerNoise: 0.025, candidates: 160,
    aggression: 0.55, guardBias: 0.35, drawBias: 0.55,
  },
  champion: {
    label: "Champion", skipName: "Vera", title: "Vera the Viper",
    blurb: "relentless takeouts",
    aimNoise: 0.0035, powerNoise: 0.012, candidates: 260,
    aggression: 1.15, guardBias: 0.1, drawBias: 0.2,
  },
};
