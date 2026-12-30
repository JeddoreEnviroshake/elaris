import { allSfxFiles, SFX_CATALOG, type SfxCue } from './sfxCatalog';
import { soundSettings } from './soundSettings';

/** The Web Audio side, behind an interface so cue routing is unit-testable. */
export interface SfxBackend {
  readonly supported: boolean;
  /** Resume the context and start fetching; must follow a user gesture. */
  unlock(urls: readonly string[]): void;
  play(url: string, volume: number, shape?: SfxShape): void;
  dispose(): void;
}

/** Per-play colouring on top of volume. */
export interface SfxShape {
  /** Playback rate; 1 is the recording's own pitch. */
  readonly rate?: number;
  readonly lowpassHz?: number;
}

const MASTER_VOLUME = 0.8;

/**
 * Plays catalog cues with per-cue cooldowns and no immediate repeat of the
 * same variant. Presentation-only: randomness here never touches the
 * simulation, and nothing is fetched until the first user gesture.
 */
export class SfxPlayer {
  private readonly lastPlayedAt = new Map<SfxCue, number>();
  private readonly lastVariant = new Map<SfxCue, number>();
  /** Plays in the current run of a settling cue (see SfxCueDefinition.settle). */
  private readonly runLength = new Map<SfxCue, number>();
  private unlocked = false;

  constructor(
    private readonly backend: SfxBackend = new BrowserSfxBackend(),
    private readonly now: () => number = () => performance.now(),
    private readonly random: () => number = Math.random,
    /** The player's volume as a 0–1 multiplier; 0 means muted. */
    private readonly level: () => number = () => soundSettings.gain(),
  ) {}

  unlock(): void {
    if (this.unlocked || !this.backend.supported) return;
    this.unlocked = true;
    this.backend.unlock(allSfxFiles());
  }

  /** Returns whether the cue was sent to the backend. */
  play(cue: SfxCue): boolean {
    if (!this.unlocked) return false;
    const level = this.level();
    if (level <= 0) return false;
    const definition = SFX_CATALOG[cue];
    const at = this.now();
    const last = this.lastPlayedAt.get(cue);
    if (last !== undefined && at - last < definition.cooldownMs) return false;
    this.lastPlayedAt.set(cue, at);
    const count = definition.files.length;
    let variant = Math.min(count - 1, Math.floor(this.random() * count));
    if (count > 1 && variant === this.lastVariant.get(cue)) variant = (variant + 1) % count;
    this.lastVariant.set(cue, variant);

    let gain = definition.volume;
    const settle = definition.settle;
    if (settle) {
      const run = last !== undefined && at - last <= settle.gapMs ? (this.runLength.get(cue) ?? 0) + 1 : 1;
      this.runLength.set(cue, run);
      if (run > settle.accent) gain *= settle.to;
    }
    const pace = definition.pace;
    if (pace && last !== undefined) {
      const quick = (pace.slowMs - (at - last)) / (pace.slowMs - pace.fastMs);
      gain *= 1 + Math.min(1, Math.max(0, quick)) * (pace.fastGain - 1);
    }
    let rate = definition.pitch;
    if (definition.vary) {
      gain *= 1 + this.spread() * definition.vary.volume;
      rate = (rate ?? 1) * (1 + this.spread() * definition.vary.pitch);
    }
    const shape: SfxShape | undefined = rate !== undefined || definition.lowpassHz !== undefined
      ? {
        ...(rate !== undefined ? { rate } : {}),
        ...(definition.lowpassHz !== undefined ? { lowpassHz: definition.lowpassHz } : {}),
      }
      : undefined;
    this.backend.play(definition.files[variant]!, gain * MASTER_VOLUME * level, shape);
    return true;
  }

  dispose(): void {
    this.backend.dispose();
  }

  /** A uniform value in [-1, 1]. */
  private spread(): number {
    return this.random() * 2 - 1;
  }
}

/** Sounds that arrive later than this after their request are dropped, not played late. */
const STALE_MS = 250;
const MAX_VOICES = 10;

class BrowserSfxBackend implements SfxBackend {
  readonly supported = typeof window !== 'undefined' && ('AudioContext' in window || 'webkitAudioContext' in window);
  private context: AudioContext | null = null;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private voices = 0;

  unlock(urls: readonly string[]): void {
    const context = this.getContext();
    if (!context) return;
    void context.resume().catch(() => {});
    for (const url of urls) this.load(context, url);
  }

  play(url: string, volume: number, shape?: SfxShape): void {
    const context = this.context;
    if (!context || context.state === 'closed') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (context.state === 'suspended') void context.resume().catch(() => {});
    const requestedAt = performance.now();
    void this.load(context, url).then((buffer) => {
      if (!buffer || this.context !== context || this.voices >= MAX_VOICES) return;
      if (performance.now() - requestedAt > STALE_MS) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      if (shape?.rate !== undefined) source.playbackRate.value = shape.rate;
      gain.gain.value = volume;
      let filter: BiquadFilterNode | null = null;
      if (shape?.lowpassHz !== undefined) {
        filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = shape.lowpassHz;
        filter.Q.value = 0.5;
        source.connect(filter).connect(gain);
      } else source.connect(gain);
      gain.connect(context.destination);
      this.voices += 1;
      source.onended = () => {
        this.voices -= 1;
        source.disconnect();
        filter?.disconnect();
        gain.disconnect();
      };
      source.start();
    });
  }

  dispose(): void {
    const context = this.context;
    this.context = null;
    this.buffers.clear();
    if (context && context.state !== 'closed') void context.close().catch(() => {});
  }

  private load(context: AudioContext, url: string): Promise<AudioBuffer | null> {
    let pending = this.buffers.get(url);
    if (!pending) {
      // A browser that can't decode Ogg (older iOS) just stays silent.
      pending = fetch(url)
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(response.statusText))))
        .then((bytes) => context.decodeAudioData(bytes))
        .catch(() => null);
      this.buffers.set(url, pending);
    }
    return pending;
  }

  private getContext(): AudioContext | null {
    if (this.context) return this.context;
    if (!this.supported) return null;
    const AudioContextConstructor = window.AudioContext
      ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    this.context = AudioContextConstructor ? new AudioContextConstructor() : null;
    return this.context;
  }
}
