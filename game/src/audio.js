// Synthesised rink sound and music: stone rumble, granite clicks, brush
// swishes, scoring fanfares, feat jingles — and a slow generative aurora
// pad with sparse plucked notes as background music. No audio files;
// everything is WebAudio oscillators and filtered noise, started on the
// first user gesture. Sound and music mute independently.

let ctx = null;
let master = null;
let musicBus = null;
let rumble = null;
let muted = false;
let musicOn = true;
let musicTimer = null;
let chordStep = 0;

export function initAudio() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  musicBus = ctx.createGain();
  musicBus.gain.value = musicOn ? 0.5 : 0;
  musicBus.connect(master);
  if (musicOn) startMusic();
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function toggleMute() {
  return setMuted(!muted);
}

export function isMuted() {
  return muted;
}

export function setMusicOn(value) {
  musicOn = value;
  if (musicBus) musicBus.gain.setTargetAtTime(musicOn ? 0.5 : 0, ctx.currentTime, 0.4);
  if (musicOn && ctx && !musicTimer) startMusic();
  return musicOn;
}

export function toggleMusic() {
  return setMusicOn(!musicOn);
}

export function isMusicOn() {
  return musicOn;
}

function noiseBuffer(seconds) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// Continuous low rumble while a stone slides; gain follows its speed,
// and the filter opens up while the sweepers polish the ice.
export function setRumble(speed, sweeping) {
  if (!ctx) return;
  if (speed <= 0.3) {
    if (rumble) rumble.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    return;
  }
  if (!rumble) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(2);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 320;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    rumble = { source, filter, gain };
  }
  const level = Math.min(0.34, speed * 0.016) * (sweeping ? 1.35 : 1);
  rumble.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.06);
  rumble.filter.frequency.setTargetAtTime(sweeping ? 950 : 320, ctx.currentTime, 0.1);
}

// Granite on granite: a bright click with a body thock under it.
export function playHit(strength) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(1900 + Math.random() * 500, t);
  osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
  const gain = ctx.createGain();
  const level = Math.min(0.5, 0.08 + strength * 0.05);
  gain.gain.setValueAtTime(level, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.14);
  const thock = ctx.createOscillator();
  thock.type = "triangle";
  thock.frequency.setValueAtTime(210, t);
  thock.frequency.exponentialRampToValueAtTime(90, t + 0.09);
  const thockGain = ctx.createGain();
  thockGain.gain.setValueAtTime(Math.min(0.3, strength * 0.03), t);
  thockGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  thock.connect(thockGain).connect(master);
  thock.start(t);
  thock.stop(t + 0.12);
}

// The soft hiss of release, and a brush whoosh while sweeping starts.
export function playRelease() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(0.25);
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1400;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  source.connect(filter).connect(gain).connect(master);
  source.start(t);
}

export function playClick() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.value = 880;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.08, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.09);
}

function note(freq, at, dur, level, type = "triangle", bus = null) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
  osc.connect(gain).connect(bus ?? master);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

// Match-end chime, end-win fanfare, feat jingle, challenge stars.
export function playChime(win) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes = win ? [523.25, 659.25, 783.99, 1046.5] : [392, 329.63, 261.63];
  notes.forEach((freq, i) => note(freq, t + i * 0.14, 0.55, 0.22));
}

export function playFanfare(big = false) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes = big
    ? [392, 523.25, 659.25, 783.99, 1046.5, 1318.5]
    : [523.25, 659.25, 783.99];
  notes.forEach((freq, i) => note(freq, t + i * 0.11, 0.6, 0.2, "triangle"));
  notes.forEach((freq, i) => note(freq / 2, t + i * 0.11, 0.6, 0.1, "sine"));
}

export function playFeatJingle() {
  if (!ctx) return;
  const t = ctx.currentTime;
  [1318.5, 1568, 2093].forEach((freq, i) => note(freq, t + i * 0.09, 0.4, 0.14, "sine"));
}

export function playStar(stars) {
  if (!ctx) return;
  const t = ctx.currentTime;
  for (let i = 0; i < stars; i++) {
    note([880, 1108.7, 1318.5][i], t + 0.15 + i * 0.22, 0.5, 0.18, "sine");
  }
}

// Generative aurora music: a slow four-chord pad (Am – F – C – G in a
// northern key) with sparse pentatonic plucks, like wind over the ice.
// Chords crossfade every six seconds; nothing ever repeats exactly.
const CHORDS = [
  [110, 164.81, 261.63, 329.63],   // Am
  [87.31, 130.81, 220, 349.23],    // F
  [130.81, 196, 261.63, 392],      // C
  [98, 146.83, 246.94, 392],       // G
];
const PLUCKS = [440, 523.25, 587.33, 659.25, 783.99, 880];

function playChord(freqs) {
  const t = ctx.currentTime;
  for (const freq of freqs) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    osc.detune.value = (Math.random() - 0.5) * 6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.045, t + 2.2);
    gain.gain.setValueAtTime(0.045, t + 4.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 6.4);
    osc.connect(gain).connect(musicBus);
    osc.start(t);
    osc.stop(t + 6.6);
  }
  // Two or three plucks scattered over the chord.
  const plucks = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < plucks; i++) {
    const freq = PLUCKS[Math.floor(Math.random() * PLUCKS.length)];
    note(freq, t + 0.6 + Math.random() * 4.6, 1.6, 0.05, "sine", musicBus);
  }
}

function startMusic() {
  if (!ctx || musicTimer) return;
  playChord(CHORDS[chordStep % CHORDS.length]);
  chordStep++;
  musicTimer = setInterval(() => {
    if (!musicOn) return;
    playChord(CHORDS[chordStep % CHORDS.length]);
    chordStep++;
  }, 6000);
}
