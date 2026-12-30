// Trims picked HaelDB takes to mono 16-bit 22.05 kHz WAV: silence cut, 5 ms fade-in,
// 40 ms fade-out, each normalised to -18 dB RMS over the voiced part (peak capped at -1 dB).
import { chromium } from '@playwright/test';
import fs from 'node:fs'; import path from 'node:path';
const SRC = 'assets-src/audio/hurt-haeldb/extracted/yelling sounds';
const OUT = 'public/audio/hurt';
const PICKS = { light: ['1yell15', '1yell9', '1yell16'], medium: ['1yell7', '1yell1', '1yell2'], heavy: ['1yell4', '1yell5', '1yell3'] };
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(); const page = await browser.newPage();
for (const [tier, names] of Object.entries(PICKS)) for (const [i, name] of names.entries()) {
  const b64 = fs.readFileSync(path.join(SRC, name + '.wav')).toString('base64');
  const res = await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const SR = 22050;
    const dec = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.buffer);
    const off = new OfflineAudioContext(1, Math.ceil(dec.duration * SR), SR);
    const src = off.createBufferSource(); src.buffer = dec; src.connect(off.destination); src.start(); // stereo -> mono downmix
    const ch = (await off.startRendering()).getChannelData(0);
    let peak = 0; for (const v of ch) peak = Math.max(peak, Math.abs(v));
    const win = Math.floor(SR * 0.01); const thr = peak * 0.05; let first = -1, last = -1, e = 0, n = 0;
    for (let i = 0; i + win <= ch.length; i += win) { let w = 0; for (let j = i; j < i + win; j++) w += ch[j] * ch[j];
      if (Math.sqrt(w / win) > thr) { if (first < 0) first = i; last = i + win; e += w; n += win; } }
    const start = Math.max(0, first - Math.floor(SR * 0.01)), end = Math.min(ch.length, last + Math.floor(SR * 0.08));
    const out = ch.slice(start, end);
    let gain = Math.pow(10, -18 / 20) / Math.sqrt(e / n); gain = Math.min(gain, Math.pow(10, -1 / 20) / peak);
    const fi = Math.floor(SR * 0.005), fo = Math.floor(SR * 0.04);
    for (let i = 0; i < out.length; i++) { let g = gain; if (i < fi) g *= i / fi; if (i > out.length - fo) g *= (out.length - i) / fo; out[i] *= g; }
    const buf = new ArrayBuffer(44 + out.length * 2), v = new DataView(buf); let o = 0;
    const s = t => { for (const c of t) v.setUint8(o++, c.charCodeAt(0)); }; const u32 = x => { v.setUint32(o, x, true); o += 4; }; const u16 = x => { v.setUint16(o, x, true); o += 2; };
    s('RIFF'); u32(36 + out.length * 2); s('WAVE'); s('fmt '); u32(16); u16(1); u16(1); u32(SR); u32(SR * 2); u16(2); u16(16); s('data'); u32(out.length * 2);
    for (const x of out) { v.setInt16(o, Math.max(-32768, Math.min(32767, Math.round(x * 32767))), true); o += 2; }
    let bin = ''; const ub = new Uint8Array(buf); for (let i = 0; i < ub.length; i++) bin += String.fromCharCode(ub[i]);
    return { b64: btoa(bin), seconds: +(out.length / SR).toFixed(2) };
  }, b64);
  const file = path.join(OUT, `grunt-${tier}-${i + 1}.wav`);
  fs.writeFileSync(file, Buffer.from(res.b64, 'base64'));
  console.log(file, name, res.seconds + 's', fs.statSync(file).size + ' B');
}
await browser.close();
