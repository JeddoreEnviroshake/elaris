/**
 * The player's sound preference: on/off plus a 0–100 volume. A device
 * preference like graphics, so it lives in localStorage and never in a save.
 * Every sound source multiplies its own levels by `gain()`.
 */
export interface SoundPreference {
  readonly enabled: boolean;
  /** Whole percent, 0–100. */
  readonly volume: number;
}

const STORAGE_KEY = 'elaris.sound';
export const DEFAULT_SOUND_PREFERENCE: SoundPreference = { enabled: true, volume: 80 };

export function parseSoundPreference(raw: string | null | undefined): SoundPreference {
  if (!raw) return DEFAULT_SOUND_PREFERENCE;
  try {
    const value = JSON.parse(raw) as Partial<SoundPreference>;
    const volume = typeof value.volume === 'number' && Number.isFinite(value.volume)
      ? Math.max(0, Math.min(100, Math.round(value.volume)))
      : DEFAULT_SOUND_PREFERENCE.volume;
    return { enabled: value.enabled !== false, volume };
  } catch {
    return DEFAULT_SOUND_PREFERENCE;
  }
}

function readPreference(): SoundPreference {
  try { return parseSoundPreference(globalThis.localStorage?.getItem(STORAGE_KEY)); } catch { return DEFAULT_SOUND_PREFERENCE; }
}

type Listener = () => void;
const listeners = new Set<Listener>();

export const soundSettings = {
  preference: readPreference(),
  /** 0 when muted, otherwise volume as a 0–1 multiplier. */
  gain(): number {
    return this.preference.enabled ? this.preference.volume / 100 : 0;
  },
  set(change: Partial<SoundPreference>): void {
    this.preference = parseSoundPreference(JSON.stringify({ ...this.preference, ...change }));
    try { globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.preference)); } catch { /* Session-only is fine. */ }
    for (const listener of listeners) listener();
  },
  /** Returns an unsubscribe function. */
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
