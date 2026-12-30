import type { DangerThreat } from '../simulation/state';
import { soundSettings } from './soundSettings';

/**
 * Outdoor ambience: a few looping beds whose levels follow the survival clock.
 * Day has birds, dusk hands over to crickets, and each danger night
 * has its own bed (poison hiss, a tense raid quiet, an Arcane Storm of gale
 * over a low humming drone: no rain, whose watery loop distracted the user).
 * Interior room tones stay in interiorAudio.ts; stepping indoors only ducks
 * these beds so the outside is still faintly there.
 */
export type AmbienceLayer = 'gale' | 'arcane' | 'fog' | 'birds' | 'crickets' | 'brook' | 'leaves' | 'embers' | 'musicBox';
export const AMBIENCE_LAYERS: readonly AmbienceLayer[] = ['gale', 'arcane', 'fog', 'birds', 'crickets', 'brook', 'leaves', 'embers', 'musicBox'];

export type AmbienceMix = Readonly<Record<AmbienceLayer, number>>;

/** Recorded loops (Elemental Forces, trimmed by scripts in the notes); the rest are synthesised. */
export const AMBIENCE_FILES: Readonly<Partial<Record<AmbienceLayer, string>>> = {
  brook: '/audio/ambience/brook.wav',
  leaves: '/audio/ambience/leaves.wav',
  embers: '/audio/ambience/embers.wav',
  gale: '/audio/ambience/gale.wav',
  fog: '/audio/ambience/fog.wav',
};

export interface AmbienceInput {
  readonly phase: 'safe' | 'danger';
  readonly threat: DangerThreat;
  /** 0 at the start of the safe phase, 1 when it ends. */
  readonly safeProgress: number;
  /** Standing inside a walk-in room. */
  readonly indoors: boolean;
  /** In an off-map temple instance, which has no sky. */
  readonly inTemple: boolean;
  /** Breathing clean air (purifier, sanctuary, town safe zone). */
  readonly sheltered: boolean;
  /** Proximity, 0–1. Absent away from the overworld. */
  readonly nearby?: Readonly<Record<'brook' | 'leaves' | 'embers', number>>;
  /**
   * Where the globe's music box can be heard (snow-globe-plan.md Phase 5):
   * faintly in the hollow base under the world, and in Elaris once the fall is
   * mended (every protection back). Absent means silent.
   */
  readonly musicBox?: 'underground' | 'sanctuary' | 'world';
}

// The daytime wind bed was removed at the user's request (its whoosh grated).
const SILENT: AmbienceMix = { gale: 0, arcane: 0, fog: 0, birds: 0, crickets: 0, brook: 0, leaves: 0, embers: 0, musicBox: 0 };
/** The music box sits under everything else: faint below ground, a little clearer in a mended Elaris. */
const MUSIC_BOX_LEVEL = { underground: 0.16, sanctuary: 0.22, world: 0.07 } as const;
const INDOOR_DUCK = 0.2;
const SHELTERED_FOG = 0.35;

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** Target level of every layer, 0–1, before the player's volume. Pure, so it is unit-tested. */
export function ambienceMixFor(input: AmbienceInput): AmbienceMix {
  if (input.inTemple) return SILENT;
  let mix: Record<AmbienceLayer, number>;
  if (input.phase === 'safe') {
    // Dusk matches the sky's (wowPresentation atmosphereCue): birds settle, crickets start.
    const dusk = smoothstep(0.62, 0.96, input.safeProgress);
    mix = { ...SILENT, birds: 0.35 * (1 - dusk), crickets: 0.7 * dusk };
  } else if (input.threat === 'fog') {
    mix = { ...SILENT, fog: input.sheltered ? SHELTERED_FOG : 0.75 };
  } else if (input.threat === 'storm') {
    mix = { ...SILENT, gale: 0.7, arcane: 0.75 };
  } else {
    mix = { ...SILENT, crickets: 0.45 };
  }
  if (input.nearby && input.phase === 'safe') {
    mix.brook = 0.18 * input.nearby.brook;
    mix.leaves = 0.32 * input.nearby.leaves;
    mix.embers = 0.22 * input.nearby.embers;
  }
  if (input.musicBox) mix.musicBox = MUSIC_BOX_LEVEL[input.musicBox];
  if (input.indoors) for (const layer of AMBIENCE_LAYERS) mix[layer] *= INDOOR_DUCK;
  return mix;
}

/** The Web Audio side, behind an interface so routing is unit-testable. */
export interface AmbienceBackend {
  readonly supported: boolean;
  /** Resume the context; must follow a user gesture. */
  unlock(): void;
  /** Fade a layer to a gain (already scaled by volume); starts or stops its loop as needed. */
  setLayer(layer: AmbienceLayer, gain: number, rampMs: number): void;
  /** Fade everything to silence quickly without forgetting the targets. */
  dispose(): void;
}

const AMBIENCE_VOLUME = 0.32;
const RAMP_MS = 2_400;
const QUICK_RAMP_MS = 200;
/** Levels move in these steps, so a slow dusk sends a handful of ramps, not one per frame. */
const STEP = 0.01;

/**
 * Routes target mixes to the backend: only changed layers are sent, nothing is
 * started before the first gesture, and a hidden tab or a muted setting fades
 * everything out.
 */
export class AmbienceBeds {
  private target: AmbienceMix = SILENT;
  private readonly sent = new Map<AmbienceLayer, number>();
  private unlocked = false;
  private readonly unsubscribeSettings: () => void;

  constructor(
    private readonly backend: AmbienceBackend = new BrowserAmbienceBackend(),
    private readonly level: () => number = () => (documentHidden() ? 0 : soundSettings.gain()),
  ) {
    this.unsubscribeSettings = soundSettings.subscribe(() => this.flush(QUICK_RAMP_MS));
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  unlock(): void {
    if (this.unlocked || !this.backend.supported) return;
    this.unlocked = true;
    this.backend.unlock();
    this.flush(RAMP_MS);
  }

  update(input: AmbienceInput): void {
    this.target = ambienceMixFor(input);
    this.flush(RAMP_MS);
  }

  /** What each layer was last told to play at, after volume. For tests and the e2e probe. */
  getSnapshot(): Readonly<Partial<Record<AmbienceLayer, number>>> {
    return Object.fromEntries(this.sent);
  }

  dispose(): void {
    this.unsubscribeSettings();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.backend.dispose();
  }

  private flush(rampMs: number): void {
    if (!this.unlocked) return;
    const level = this.level() * AMBIENCE_VOLUME;
    for (const layer of AMBIENCE_LAYERS) {
      const gain = Math.round((this.target[layer] * level) / (STEP * AMBIENCE_VOLUME)) * STEP * AMBIENCE_VOLUME;
      const previous = this.sent.get(layer) ?? 0;
      if (Math.abs(gain - previous) < 1e-6) continue;
      this.sent.set(layer, gain);
      // Follow a walk past a sound source faster than the slow sky transitions.
      const local = layer === 'leaves' || layer === 'brook' || layer === 'embers';
      this.backend.setLayer(layer, gain, local ? Math.min(850, rampMs) : rampMs);
    }
  }

  private readonly onVisibilityChange = (): void => this.flush(QUICK_RAMP_MS);
}

/* ---------- Browser backend ---------- */

const SYNTH_RATE = 22_050;

/** Small seeded generator: reproducible for tests, with a fresh bird sequence each session. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Adds one tone burst into a looping buffer, wrapping past the end so the loop has no seam. */
function addTone(
  samples: Float32Array,
  start: number,
  length: number,
  frequencyAt: (progress: number) => number,
  amplitude: number,
): void {
  let phase = 0;
  for (let index = 0; index < length; index += 1) {
    const progress = index / length;
    phase += (2 * Math.PI * frequencyAt(progress)) / SYNTH_RATE;
    const envelope = Math.sin(Math.PI * progress) ** 2;
    samples[(start + index) % samples.length]! += Math.sin(phase) * envelope * amplitude;
  }
}

/** Field crickets: short pulse trains near 4.5 kHz from a few individuals at different distances. */
export function synthCrickets(seconds = 6): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(SYNTH_RATE * seconds);
  const random = seeded(4_211);
  for (let cricket = 0; cricket < 4; cricket += 1) {
    const pitch = 4_200 + random() * 700;
    const loudness = 0.05 + random() * 0.09;
    const period = 0.55 + random() * 0.35;
    let at = random() * period;
    while (at < seconds) {
      const pulses = 3 + Math.floor(random() * 2);
      for (let pulse = 0; pulse < pulses; pulse += 1) {
        const start = Math.floor((at + pulse * 0.032) * SYNTH_RATE);
        addTone(samples, start, Math.floor(0.014 * SYNTH_RATE), () => pitch, loudness);
      }
      at += period * (0.9 + random() * 0.2);
    }
  }
  return samples;
}

/** Songbirds: sparse whistled sweeps and short trills, far enough apart to stay in the background. */
export function synthBirds(seconds = 47, seed = 9_173): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(SYNTH_RATE * seconds);
  const random = seeded(seed);
  let at = 0.4;
  while (at < seconds) {
    const base = 2_300 + random() * 1_600;
    const loudness = 0.05 + random() * 0.1;
    if (random() < 0.4) {
      // A trill: quick repeated notes, each a small upward flick.
      const notes = 4 + Math.floor(random() * 5);
      for (let note = 0; note < notes; note += 1) {
        const start = Math.floor((at + note * 0.075) * SYNTH_RATE);
        addTone(samples, start, Math.floor(0.05 * SYNTH_RATE), (p) => base * (1 + 0.18 * p), loudness * 0.8);
      }
      at += notes * 0.075;
    } else {
      // A whistle: a longer sweep with a little vibrato, up or down.
      const rise = random() < 0.5 ? 1 : -1;
      const length = 0.12 + random() * 0.2;
      const vibrato = 18 + random() * 14;
      addTone(samples, Math.floor(at * SYNTH_RATE), Math.floor(length * SYNTH_RATE),
        (p) => base * (1 + rise * 0.35 * p) + Math.sin(p * length * vibrato * 2 * Math.PI) * 90, loudness);
      at += length;
    }
    at += 3.5 + random() * 6;
  }
  return samples;
}

/**
 * Arcane Storm drone: a soft low pad (root, fifth, a slightly sharp octave that
 * beats slowly) with a faint high shimmer, swelling in and out. Every frequency
 * and swell is a whole number of cycles per loop, so the loop has no seam.
 */
export function synthArcane(seconds = 20): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(SYNTH_RATE * seconds);
  const partials: ReadonlyArray<readonly [frequency: number, amplitude: number, swellHz: number, swellPhase: number]> = [
    [110, 0.34, 0.1, 0],
    [164.8, 0.22, 0.15, 1.3],
    [220.35, 0.18, 0.05, 2.1],
    [329.6, 0.07, 0.2, 0.7],
    [880.1, 0.025, 0.25, 2.9],
    [1320.2, 0.015, 0.35, 4.2],
  ];
  for (let index = 0; index < samples.length; index += 1) {
    const time = index / SYNTH_RATE;
    let value = 0;
    for (const [frequency, amplitude, swellHz, swellPhase] of partials) {
      const swell = 0.55 + 0.45 * Math.sin(2 * Math.PI * swellHz * time + swellPhase);
      value += Math.sin(2 * Math.PI * frequency * time) * amplitude * swell;
    }
    samples[index] = value * 0.3;
  }
  return samples;
}

/** One plucked steel tine: a bright attack that falls away to a pure ring. Wraps past the end of the loop. */
function addTine(samples: Float32Array, start: number, frequency: number, amplitude: number): void {
  const decay = 1.3 - 0.45 * Math.min(1, Math.max(0, (frequency - 260) / 1_300));
  const length = Math.floor(decay * 5 * SYNTH_RATE);
  for (let index = 0; index < length; index += 1) {
    const time = index / SYNTH_RATE;
    const attack = Math.min(1, time / 0.002);
    const ring = Math.exp(-time / decay);
    const body = Math.sin(2 * Math.PI * frequency * time)
      + 0.22 * Math.sin(4 * Math.PI * frequency * time) * Math.exp(-time / (decay * 0.3))
      + 0.08 * Math.sin(2 * Math.PI * frequency * 5.4 * time) * Math.exp(-time / 0.04);
    samples[(start + index) % samples.length]! += body * attack * ring * amplitude;
  }
}

/** Sixteen bars of an original waltz, one note a beat (0 holds); the bass plays on each bar's first beat. */
const MUSIC_BOX_TUNE: readonly number[] = [
  76, 79, 84, 83, 79, 76, 74, 79, 83, 81, 79, 0, 76, 79, 84, 86, 84, 81, 79, 76, 77, 74, 0, 0,
  84, 88, 86, 84, 83, 81, 83, 86, 84, 81, 79, 0, 76, 79, 81, 84, 86, 88, 86, 83, 79, 84, 0, 0,
];
const MUSIC_BOX_BASS: readonly number[] = [60, 64, 55, 55, 60, 53, 60, 55, 57, 57, 55, 53, 60, 57, 55, 60];
const MUSIC_BOX_BEAT_SECONDS = 0.9;

/**
 * The globe's music box, heard from the works under the world: a slow waltz on
 * plucked tines. Synthesised here, not recorded. Each tine's ring wraps past
 * the end, so the loop has no seam.
 */
export function synthMusicBox(): Float32Array<ArrayBuffer> {
  const beat = Math.round(MUSIC_BOX_BEAT_SECONDS * SYNTH_RATE);
  const samples = new Float32Array(beat * MUSIC_BOX_TUNE.length);
  const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);
  MUSIC_BOX_TUNE.forEach((note, index) => {
    if (note > 0) addTine(samples, index * beat, hz(note), 0.11);
  });
  MUSIC_BOX_BASS.forEach((note, bar) => addTine(samples, bar * 3 * beat, hz(note), 0.07));
  return samples;
}

const SYNTHS: Readonly<Partial<Record<AmbienceLayer, () => Float32Array<ArrayBuffer>>>> = {
  birds: () => synthBirds(47, Math.floor(Math.random() * 2 ** 32)),
  crickets: () => synthCrickets(),
  arcane: () => synthArcane(),
  musicBox: () => synthMusicBox(),
};

interface PlayingLayer {
  readonly gain: GainNode;
  source: AudioBufferSourceNode | null;
  stopTimer: ReturnType<typeof setTimeout> | null;
}

class BrowserAmbienceBackend implements AmbienceBackend {
  readonly supported = typeof window !== 'undefined' && ('AudioContext' in window || 'webkitAudioContext' in window);
  private context: AudioContext | null = null;
  private readonly buffers = new Map<AmbienceLayer, Promise<AudioBuffer | null>>();
  private readonly layers = new Map<AmbienceLayer, PlayingLayer>();

  unlock(): void {
    const context = this.getContext();
    if (context) void context.resume().catch(() => {});
  }

  setLayer(layer: AmbienceLayer, gain: number, rampMs: number): void {
    const context = this.context;
    if (!context || context.state === 'closed') return;
    let playing = this.layers.get(layer);
    if (!playing) {
      if (gain <= 0) return;
      const node = context.createGain();
      node.gain.value = 0;
      node.connect(context.destination);
      playing = { gain: node, source: null, stopTimer: null };
      this.layers.set(layer, playing);
    }
    const parameter = playing.gain.gain;
    const now = context.currentTime;
    parameter.cancelScheduledValues(now);
    parameter.setValueAtTime(parameter.value, now);
    parameter.linearRampToValueAtTime(Math.max(0, gain), now + rampMs / 1_000);

    if (playing.stopTimer) clearTimeout(playing.stopTimer);
    playing.stopTimer = null;
    if (gain > 0) {
      if (!playing.source) this.startLoop(context, layer, playing);
    } else {
      // Stop the loop once it has faded, so silent layers cost nothing.
      const current = playing;
      current.stopTimer = setTimeout(() => {
        current.stopTimer = null;
        try { current.source?.stop(); } catch { /* still loading, never started */ }
        current.source?.disconnect();
        current.source = null;
      }, rampMs + 60);
    }
  }

  dispose(): void {
    for (const playing of this.layers.values()) if (playing.stopTimer) clearTimeout(playing.stopTimer);
    this.layers.clear();
    this.buffers.clear();
    const context = this.context;
    this.context = null;
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  }

  private startLoop(context: AudioContext, layer: AmbienceLayer, playing: PlayingLayer): void {
    const source = context.createBufferSource();
    source.loop = true;
    playing.source = source;
    void this.load(context, layer).then((buffer) => {
      if (!buffer || playing.source !== source || this.context !== context) return;
      source.buffer = buffer;
      source.connect(playing.gain);
      // Each bed starts somewhere in its loop, so two reloads never line up the same.
      source.start(0, Math.random() * buffer.duration);
    });
  }

  private load(context: AudioContext, layer: AmbienceLayer): Promise<AudioBuffer | null> {
    let pending = this.buffers.get(layer);
    if (pending) return pending;
    const file = AMBIENCE_FILES[layer];
    const synth = SYNTHS[layer];
    if (file) {
      pending = fetch(file)
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.statusText))))
        .then((bytes) => context.decodeAudioData(bytes))
        .catch(() => null);
    } else if (synth) {
      const samples = synth();
      const buffer = context.createBuffer(1, samples.length, SYNTH_RATE);
      buffer.copyToChannel(samples, 0);
      pending = Promise.resolve(buffer);
    } else {
      pending = Promise.resolve(null);
    }
    this.buffers.set(layer, pending);
    return pending;
  }

  private getContext(): AudioContext | null {
    if (this.context) return this.context;
    if (!this.supported) return null;
    const AudioContextConstructor = window.AudioContext ?? window.webkitAudioContext;
    this.context = AudioContextConstructor ? new AudioContextConstructor() : null;
    return this.context;
  }
}

function documentHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}
