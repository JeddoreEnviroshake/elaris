import { allSfxFiles, SFX_CATALOG, type SfxCue } from './sfxCatalog';
import { soundSettings } from './soundSettings';

/** The Web Audio side, behind an interface so cue routing is unit-testable. */
export interface SfxBackend {
  readonly supported: boolean;
  /** Resume the context and start fetching; must follow a user gesture. */
  unlock(urls: readonly string[]): void;
  play(url: string, volume: number): void;
  dispose(): void;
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
    this.backend.play(definition.files[variant]!, definition.volume * MASTER_VOLUME * level);
    return true;
  }

  dispose(): void {
    this.backend.dispose();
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

  play(url: string, volume: number): void {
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
      gain.gain.value = volume;
      source.connect(gain).connect(context.destination);
      this.voices += 1;
      source.onended = () => {
        this.voices -= 1;
        source.disconnect();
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
