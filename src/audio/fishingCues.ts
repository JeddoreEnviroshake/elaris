/**
 * Five short synthesised fishing cues (cast plop, bite splash, hook click,
 * landed chime, line snap). Generated with Web Audio so no asset ships, and
 * silent wherever audio is unavailable or not yet unlocked by a gesture.
 */
import { soundSettings } from './soundSettings';

export type FishingCue = 'cast' | 'bite' | 'hook' | 'landed' | 'snap';

let context: AudioContext | null = null;
/** The player's volume for the cue being played (soundSettings). */
let cueLevel = 1;

function audio(): AudioContext | null {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    context ??= new Ctor();
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
    return context;
  } catch {
    return null;
  }
}

function tone(ctx: AudioContext, start: number, from: number, to: number, duration: number, volume: number, type: OscillatorType = 'sine'): void {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume * cueLevel, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function noise(ctx: AudioContext, start: number, duration: number, volume: number, cutoff: number): void {
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Presentation-only noise: never touches simulation state.
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  gain.gain.value = volume * cueLevel;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(start);
}

export function playFishingCue(cue: FishingCue): void {
  cueLevel = soundSettings.gain();
  if (cueLevel <= 0) return;
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  switch (cue) {
    case 'cast': tone(ctx, now, 520, 180, 0.18, 0.12); noise(ctx, now + 0.12, 0.12, 0.08, 1200); break;
    case 'bite': noise(ctx, now, 0.22, 0.18, 1800); tone(ctx, now, 300, 140, 0.15, 0.08); break;
    case 'hook': tone(ctx, now, 900, 700, 0.06, 0.1, 'square'); break;
    case 'landed': tone(ctx, now, 523, 523, 0.14, 0.1); tone(ctx, now + 0.12, 784, 784, 0.22, 0.1); break;
    case 'snap': tone(ctx, now, 1400, 200, 0.12, 0.12, 'sawtooth'); break;
  }
}
