// Broomweather rink geometry and tuning, in rink units (roughly half-metres).
// The sheet runs left to right: hack at the left, the house at the right.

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
  { id: 0, name: "Ember", short: "EMB", handle: "#d64533", handleDark: "#8f2718", cloth: "#b73a2a" },
  { id: 1, name: "Fjord", short: "FJO", handle: "#e9b93b", handleDark: "#9a7414", cloth: "#2c5f7c" },
];

export const MATCH = {
  ends: 4,
  stonesPerEnd: 4,    // per team; a short club match that stays readable
  throwSeconds: 0,     // no clock: thinking time is part of curling
};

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

export const CALLED_SHOTS = [
  { id: "draw", name: "Draw", blurb: "into the house" },
  { id: "guard", name: "Guard", blurb: "front guard" },
  { id: "takeout", name: "Takeout", blurb: "knock one out" },
  { id: "freeze", name: "Freeze", blurb: "touch a counter" },
];

export const DIFFICULTY = {
  club: { label: "Club", aimNoise: 0.016, powerNoise: 0.045, candidates: 90 },
  skip: { label: "Skip", aimNoise: 0.008, powerNoise: 0.025, candidates: 160 },
  champion: { label: "Champion", aimNoise: 0.0035, powerNoise: 0.012, candidates: 260 },
};
