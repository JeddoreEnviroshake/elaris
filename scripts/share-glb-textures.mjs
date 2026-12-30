// Move textures embedded in curated GLBs into one shared, content-addressed
// folder so each image ships once instead of once per model.
//
// Usage: node scripts/share-glb-textures.mjs
// Idempotent: GLBs whose images already point at a uri are left untouched.
// Run after scripts/import-quaternius.py or import-architecture-details.py.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', '3d');
const SHARED = join(ROOT, 'shared-textures');
const PACKS = ['quaternius-nature', 'quaternius-village'];
const EXTENSION = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

function readGlb(bytes) {
  if (bytes.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  const jsonLength = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
  const binStart = 20 + jsonLength;
  const bin = binStart < bytes.length ? bytes.subarray(binStart + 8, binStart + 8 + bytes.readUInt32LE(binStart)) : Buffer.alloc(0);
  return { json, bin };
}

function writeGlb(json, bin) {
  let jsonBytes = Buffer.from(JSON.stringify(json));
  jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(-jsonBytes.length & 3, 0x20)]);
  const binBytes = Buffer.concat([bin, Buffer.alloc(-bin.length & 3)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBytes.length + 8 + binBytes.length, 8);
  const chunk = (length, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(length, 0); b.writeUInt32LE(type, 4); return b; };
  return Buffer.concat([header, chunk(jsonBytes.length, 0x4e4f534a), jsonBytes, chunk(binBytes.length, 0x004e4942), binBytes]);
}

/** Drop the given bufferViews, repack the binary chunk, and renumber every reference. */
function dropBufferViews(json, bin, dropped) {
  const remap = new Map();
  const views = [];
  const parts = [];
  let offset = 0;
  json.bufferViews.forEach((view, index) => {
    if (dropped.has(index)) return;
    const pad = -offset & 3;
    if (pad) { parts.push(Buffer.alloc(pad)); offset += pad; }
    const start = view.byteOffset ?? 0;
    parts.push(bin.subarray(start, start + view.byteLength));
    remap.set(index, views.length);
    views.push({ ...view, byteOffset: offset });
    offset += view.byteLength;
  });
  const fix = (holder) => {
    if (holder?.bufferView === undefined) return;
    if (!remap.has(holder.bufferView)) throw new Error(`dangling bufferView ${holder.bufferView}`);
    holder.bufferView = remap.get(holder.bufferView);
  };
  for (const accessor of json.accessors ?? []) {
    fix(accessor); fix(accessor.sparse?.indices); fix(accessor.sparse?.values);
  }
  for (const image of json.images ?? []) fix(image);
  json.bufferViews = views;
  const packed = Buffer.concat(parts);
  json.buffers = [{ byteLength: packed.length }];
  return packed;
}

function glbsIn(directory) {
  return readdirSync(directory).map(name => join(directory, name))
    .filter(path => statSync(path).isFile() && path.endsWith('.glb'));
}

mkdirSync(SHARED, { recursive: true });
let before = 0, after = 0, moved = 0;
const written = new Set();
for (const pack of PACKS) {
  for (const file of glbsIn(join(ROOT, pack))) {
    const bytes = readFileSync(file);
    const { json, bin } = readGlb(bytes);
    const embedded = (json.images ?? []).filter(image => image.bufferView !== undefined);
    if (!embedded.length) continue;
    const dropped = new Set();
    for (const image of embedded) {
      const view = json.bufferViews[image.bufferView];
      const data = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
      const hash = createHash('sha256').update(data).digest('hex').slice(0, 12);
      const stem = (image.name ?? 'texture').replace(/[^A-Za-z0-9_-]/g, '_');
      const target = join(SHARED, `${stem}-${hash}.${EXTENSION[image.mimeType] ?? 'png'}`);
      if (!existsSync(target)) writeFileSync(target, data);
      written.add(target);
      dropped.add(image.bufferView);
      delete image.bufferView;
      delete image.mimeType;
      image.uri = relative(dirname(file), target).split('\\').join('/');
      moved++;
    }
    const packed = dropBufferViews(json, bin, dropped);
    const output = writeGlb(json, packed);
    writeFileSync(file, output);
    before += bytes.length; after += output.length;
    console.log(`${pack}/${basename(file)}: ${bytes.length.toLocaleString()} -> ${output.length.toLocaleString()} bytes`);
  }
}
let shared = 0;
for (const path of written) shared += statSync(path).size;
console.log(`\n${moved} embedded images -> ${written.size} shared files (${(shared / 1e6).toFixed(2)} MB)`);
console.log(`GLBs ${(before / 1e6).toFixed(2)} MB -> ${(after / 1e6).toFixed(2)} MB; total now ${((after + shared) / 1e6).toFixed(2)} MB`);
