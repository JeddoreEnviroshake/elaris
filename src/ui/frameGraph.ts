/**
 * A frame-time strip for checking stutter on a real phone.
 *
 * Shows the last 5 s of frames, the share over 25 ms and 33 ms, and tags the
 * worst spikes with the phase that took longest in them. It also says whether
 * the frame is limited by the CPU or the GPU: GPU time comes from
 * `EXT_disjoint_timer_query_webgl2` where the browser offers it; elsewhere the
 * strip compares the CPU work it measured with the frame interval.
 *
 * It costs nothing while off. While on, it wraps the renderer's and the world
 * scene's phase methods on the live instances, so no game code calls into it.
 * Turn it on with `?frames=1` (remembered; `?frames=0` turns it off) or the
 * Admin "Frame graph" button.
 */
import type Phaser from 'phaser';

const STORAGE_KEY = 'elaris.frameGraph';
const WINDOW_MS = 5000;
const SCALE_MS = 66;

interface Sample { at: number; interval: number; cpu: number; phases: Record<string, number> }
// The members it times, reached on the live objects without widening their types.
type Callable = (...args: unknown[]) => unknown;
type Wrappable = Record<string, unknown>;
interface TimerQueryExt { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

/** Whether the graph should start, after applying a `?frames=` URL switch. */
export function frameGraphWanted(): boolean {
  try {
    const flag = new URLSearchParams(window.location.search).get('frames');
    if (flag === '1') localStorage.setItem(STORAGE_KEY, '1');
    else if (flag === '0') localStorage.removeItem(STORAGE_KEY);
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return new URLSearchParams(window.location.search).get('frames') === '1';
  }
}

export class FrameGraph {
  private readonly canvas = document.createElement('canvas');
  private readonly context: CanvasRenderingContext2D;
  private readonly samples: Sample[] = [];
  private current: Record<string, number> = {};
  /** Work done in the previous frame: it is what delayed the frame this tick ends. */
  private previous: Record<string, number> = {};
  private readonly restores: Array<() => void> = [];
  private sceneWrapped: object | null = null;
  private last = 0;
  private raf = 0;
  private drawCountdown = 0;
  private readonly gpuTimes: number[] = [];
  private gl: WebGL2RenderingContext | null = null;
  private timer: TimerQueryExt | null = null;
  private readonly pendingQueries: WebGLQuery[] = [];
  private mode = '';
  private modeCheckedAt = 0;

  constructor(private readonly game: Phaser.Game, private readonly renderer3d: object) {
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Frame graph needs a 2D canvas');
    this.context = context;
    Object.assign(this.canvas.style, {
      position: 'fixed', left: '50%', transform: 'translateX(-50%)', top: 'calc(env(safe-area-inset-top, 0px) + 236px)', // below the minimap, clear of the HUD
      width: '300px', height: '98px', zIndex: '9000', pointerEvents: 'none', borderRadius: '6px',
    } satisfies Partial<CSSStyleDeclaration>);
    this.canvas.dataset.frameGraph = '';
    this.canvas.setAttribute('aria-hidden', 'true');
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = 300 * ratio; this.canvas.height = 98 * ratio;
    this.context.scale(ratio, ratio);
    document.body.appendChild(this.canvas);
    this.wrapRenderer();
    this.raf = requestAnimationFrame(this.tick);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    for (const restore of this.restores.splice(0).reverse()) restore();
    for (const query of this.pendingQueries.splice(0)) this.gl?.deleteQuery(query);
    this.canvas.remove();
  }

  /** Time a method on a live object into the current frame's phase `label`. */
  private wrap(target: unknown, name: string, label: string, around?: { before: () => void; after: () => void }): void {
    const owner = target as Wrappable | null;
    const original = owner?.[name];
    if (!owner || typeof original !== 'function') return;
    const hadOwn = Object.prototype.hasOwnProperty.call(owner, name);
    const phases = () => this.current;
    owner[name] = function (this: unknown, ...args: unknown[]) {
      around?.before();
      const start = performance.now();
      try { return (original as Callable).apply(this, args); } finally {
        const bucket = phases(); bucket[label] = (bucket[label] ?? 0) + performance.now() - start;
        around?.after();
      }
    };
    this.restores.push(() => { if (hadOwn) owner[name] = original; else delete owner[name]; });
  }

  private wrapRenderer(): void {
    const r = this.renderer3d as Wrappable;
    this.wrap(r, 'streamEntities', 'stream');
    this.wrap(r, 'streamTownRooms', 'rooms');
    this.wrap(r, 'buildAhead', 'build-ahead');
    this.wrap(r, 'syncShownNeighbour', 'neighbour');
    this.wrap(r, 'maintainShownNeighbour', 'neighbour');
    this.wrap(r, 'dressWorldRelief', 'relief');
    const webgl = r.renderer as { getContext?: () => WebGLRenderingContext | WebGL2RenderingContext } | undefined;
    const gl = webgl?.getContext?.();
    if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      this.gl = gl;
      this.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerQueryExt | null;
    }
    let query: WebGLQuery | null = null;
    this.wrap(r.finish, 'render', 'render', {
      before: () => {
        if (!this.gl || !this.timer || this.pendingQueries.length > 4) return;
        query = this.gl.createQuery();
        if (query) this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, query);
      },
      after: () => {
        if (!query || !this.gl || !this.timer) return;
        this.gl.endQuery(this.timer.TIME_ELAPSED_EXT);
        this.pendingQueries.push(query); query = null;
      },
    });
  }

  /** The world scene restarts with each world, so its methods are wrapped when it appears. */
  private wrapScene(): void {
    const scene = this.game.scene.getScene('world') as unknown as Wrappable | null;
    if (!scene || scene === this.sceneWrapped || !scene.loop) return;
    this.sceneWrapped = scene;
    this.wrap(scene.loop, 'advance', 'simulation');
    this.wrap(scene, 'refreshHudNow', 'hud');
    this.wrap(scene, 'refreshMenusNow', 'hud');
  }

  /** Collect finished GPU timings; a disjoint (clock-changed) result is thrown away. */
  private readGpu(): void {
    const gl = this.gl, timer = this.timer;
    if (!gl || !timer) return;
    const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT) as boolean;
    while (this.pendingQueries.length) {
      const query = this.pendingQueries[0]!;
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break;
      const ns = gl.getQueryParameter(query, gl.QUERY_RESULT) as number;
      this.pendingQueries.shift(); gl.deleteQuery(query);
      if (!disjoint) { this.gpuTimes.push(ns / 1e6); if (this.gpuTimes.length > 300) this.gpuTimes.shift(); }
    }
  }

  private readonly tick = (now: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    this.wrapScene();
    this.readGpu();
    // The game's frame runs before this callback in the same animation frame, so
    // its work shows up as the gap before the *next* tick: pair the two.
    if (this.last) {
      const phases = this.previous;
      let cpu = 0; for (const value of Object.values(phases)) cpu += value;
      this.samples.push({ at: now, interval: now - this.last, cpu, phases });
      while (this.samples.length && now - this.samples[0]!.at > WINDOW_MS) this.samples.shift();
    }
    this.previous = this.current;
    this.current = {};
    this.last = now;
    if (now - this.modeCheckedAt > 1000) {
      this.modeCheckedAt = now;
      const snapshot = (this.renderer3d as { getSnapshot?: () => { graphicsMode?: string } }).getSnapshot?.();
      this.mode = snapshot?.graphicsMode === 'performance' ? 'Performance (30 FPS cap)' : 'Quality';
    }
    // Drawing every third frame keeps the graph's own cost out of what it measures.
    if (this.drawCountdown-- <= 0) { this.drawCountdown = 2; this.draw(); }
  };

  /** The three worst frames over 25 ms in the window, each as "phase ms" or "ms unmeasured". */
  spikes(): string[] {
    return this.samples.filter((s) => s.interval > 25).sort((a, b) => b.interval - a.interval).slice(0, 3).map((s) => {
      let top = '', topMs = 0;
      for (const [phase, ms] of Object.entries(s.phases)) if (ms > topMs) { top = phase; topMs = ms; }
      // Name a phase only when it explains most of the overrun; otherwise the time went
      // somewhere unmeasured (garbage collection, the browser, the GPU, a paused tab).
      return topMs >= 2 && topMs >= (s.interval - 16.7) * 0.5 ? `${top} ${topMs.toFixed(0)}` : `${s.interval.toFixed(0)} unmeasured`;
    });
  }

  private draw(): void {
    const c = this.context, samples = this.samples, w = 300, h = 98, graphTop = 52, graphH = h - graphTop - 2;
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(8,14,10,0.72)'; c.fillRect(0, 0, w, h);
    if (!samples.length) return;
    const intervals = samples.map((s) => s.interval).sort((a, b) => a - b);
    const pick = (values: number[], p: number) => values[Math.min(values.length - 1, Math.floor(p * values.length))] ?? 0;
    const over25 = samples.filter((s) => s.interval > 25).length, over33 = samples.filter((s) => s.interval > 33.4).length;
    const cpu = pick(samples.map((s) => s.cpu).sort((a, b) => a - b), 0.5);
    const frame = pick(intervals, 0.5);
    const gpuSorted = [...this.gpuTimes].sort((a, b) => a - b);
    const gpu = gpuSorted.length ? pick(gpuSorted, 0.5) : null;
    let verdict: string;
    if (gpu !== null) verdict = gpu > cpu && gpu > frame * 0.6 ? 'GPU-bound' : cpu > frame * 0.6 ? 'CPU-bound' : 'headroom';
    else verdict = cpu > frame * 0.6 ? 'CPU-bound' : frame > 20 && !this.mode.startsWith('Perf') ? 'likely GPU (no timer)' : 'headroom';
    c.font = '600 10px system-ui, sans-serif'; c.fillStyle = '#e8f0ea'; c.textBaseline = 'top';
    c.fillText(`${(1000 / Math.max(1, frame)).toFixed(0)} fps · p50 ${frame.toFixed(1)} · p95 ${pick(intervals, 0.95).toFixed(1)} · max ${intervals[intervals.length - 1]!.toFixed(0)} ms`, 6, 4);
    c.fillText(`>25 ms ${(100 * over25 / samples.length).toFixed(1)}% · >33 ms ${(100 * over33 / samples.length).toFixed(1)}% · ${this.mode}`, 6, 16);
    c.fillStyle = verdict === 'headroom' ? '#9be3a8' : '#ffd28a';
    c.fillText(`CPU ${cpu.toFixed(1)} · GPU ${gpu === null ? 'n/a' : gpu.toFixed(1)} ms → ${verdict}`, 6, 28);
    // Bars, newest on the right, with guides at 60 and 30 fps.
    const barW = w / Math.max(150, samples.length);
    const y = (ms: number) => graphTop + graphH - Math.min(1, ms / SCALE_MS) * graphH;
    samples.forEach((s, i) => {
      c.fillStyle = s.interval > 33.4 ? '#ef6464' : s.interval > 25 ? '#f0a24f' : s.interval > 17.5 ? '#e8d46a' : '#59c879';
      const x = w - (samples.length - i) * barW;
      c.fillRect(x, y(s.interval), Math.max(1, barW - 0.3), graphTop + graphH - y(s.interval));
    });
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1;
    for (const guide of [16.7, 33.3]) { c.beginPath(); c.moveTo(0, y(guide) + 0.5); c.lineTo(w, y(guide) + 0.5); c.stroke(); }
    // The three worst spikes, each named by the phase that took longest in it.
    c.font = '600 10px system-ui, sans-serif'; c.fillStyle = '#ffd6d6';
    const worst = this.spikes();
    c.fillText(worst.length ? `Spikes: ${worst.join(' · ')}` : 'Spikes: none over 25 ms', 6, 40);
  }
}

let active: FrameGraph | null = null;

/** Start or stop the graph for this game; returns whether it is now on. */
export function setFrameGraph(game: Phaser.Game, renderer3d: object, on: boolean): boolean {
  try { if (on) localStorage.setItem(STORAGE_KEY, '1'); else localStorage.removeItem(STORAGE_KEY); } catch { /* private mode */ }
  if (on && !active) {
    const graph = new FrameGraph(game, renderer3d);
    active = graph;
    game.events.once('destroy', () => { graph.destroy(); if (active === graph) active = null; });
  } else if (!on && active) { active.destroy(); active = null; }
  return active !== null;
}

export function frameGraphOn(): boolean { return active !== null; }

/** The running graph's worst spikes, for tests and the console. */
export function frameGraphSpikes(): string[] { return active?.spikes() ?? []; }
