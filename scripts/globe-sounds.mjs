// Synthesises the snow globe's two Shake sounds (snow-globe-plan.md Phase 3)
// into public/audio/globe/. Original, generated here, no source recordings.
//   node scripts/globe-sounds.mjs
// Deterministic: the same script always writes the same bytes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio', 'globe');

function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function wav(samples) {
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  const gain = peak > 0 ? .8 / peak : 0;
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((value, index) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value * gain)) * 32767), index * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24); header.writeUInt32LE(RATE * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const smooth = (edge0, edge1, x) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** The globe lifted and shaken: a deep, slow roll with the glass ringing faintly above it. */
function glassRumble() {
  const seconds = 3.4;
  const random = rng(7);
  const out = new Float32Array(Math.round(seconds * RATE));
  let brown = 0, low = 0;
  for (let i = 0; i < out.length; i += 1) {
    const t = i / RATE;
    const envelope = smooth(0, .55, t) * (1 - smooth(1.9, seconds, t));
    brown = (brown + (random() * 2 - 1) * .02) * .998;
    low += (brown - low) * .03;
    const roll = 1 + .35 * Math.sin(2 * Math.PI * 1.7 * t) * Math.sin(2 * Math.PI * .45 * t);
    const body = (low * 9 + .35 * Math.sin(2 * Math.PI * 41 * t) + .22 * Math.sin(2 * Math.PI * 58 * t + 1.1)) * roll;
    // Glass partials, slightly detuned, with a slow tremor.
    let glass = 0;
    for (const [hz, amount] of [[1830, .05], [2710, .035], [3970, .02]]) {
      glass += amount * Math.sin(2 * Math.PI * hz * t + .4 * Math.sin(2 * Math.PI * 5.3 * t));
    }
    out[i] = envelope * (body + glass * (.4 + .6 * Math.abs(Math.sin(2 * Math.PI * .8 * t))));
  }
  return out;
}

/** Glitter settling: a thinning scatter of tiny bell tones. */
function settleChimes() {
  const seconds = 3.0;
  const random = rng(19);
  const notes = [1568, 1760, 2093, 2349, 2637, 3136];
  const out = new Float32Array(Math.round(seconds * RATE));
  let at = .02;
  for (let strike = 0; strike < 11; strike += 1) {
    const hz = notes[Math.floor(random() * notes.length)];
    const loud = .55 + .45 * random();
    const start = Math.round(at * RATE);
    const decay = .35 + .3 * random();
    for (let i = start; i < out.length; i += 1) {
      const t = (i - start) / RATE;
      if (t > decay * 6) break;
      const ring = Math.exp(-t / decay);
      const attack = Math.min(1, t / .003);
      out[i] += loud * attack * ring * (Math.sin(2 * Math.PI * hz * t) + .3 * Math.sin(2 * Math.PI * hz * 2.76 * t) * Math.exp(-t / (decay * .4)));
    }
    at += .06 + .2 * random() * (1 + strike / 6);
  }
  return out;
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'glass-rumble.wav'), wav(glassRumble()));
writeFileSync(join(OUT, 'settle-chimes.wav'), wav(settleChimes()));
console.log('wrote', OUT);
