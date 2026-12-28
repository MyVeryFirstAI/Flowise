// Packs models and motion data with gzip under their own names; pilot/src/unpack.js opens them. The sixty small pictures of ground,
// stone and wood go into one file (assets/world/layers.pack, list in pilot/src/pack.js); the single files stay for tools, but need not be published. The last step before publishing:
// the build scripts write plain files, both kinds load. Pictures are left alone (they are packed already).
//   node pilot/tools/pack.mjs                 what it would save        --write   do it        --unpack   back to plain files
//   --layers       only the small pictures
//   --single       models packed, small pictures left as files of their own (a host that wants to see every picture under its own kind: publish.mjs does this)
//   --dir folder   another folder than pilot/assets (a copy)           Run files.mjs --write afterwards.
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { parseArgs, ROOT } from './lib.mjs';

const args = parseArgs(), dir = path.resolve(ROOT, args.dir ?? 'pilot/assets'), LEAST = 0.94;       // less than 6 % is not worth the unpacking
const LAYERS = /^[gsr]\d+_[dn]\.(webp|jpg)$/;
let before = 0, after = 0;
if (!args.layers) for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
  if (!e.isFile() || !/\.(glb|bin)$/.test(e.name)) continue;
  const file = path.join(e.parentPath, e.name), data = fs.readFileSync(file), packed = data[0] === 0x1f && data[1] === 0x8b, plain = packed ? gunzipSync(data) : data;
  const small = args.unpack ? plain : gzipSync(plain, { level: 9 }), best = args.unpack || small.length < plain.length * LEAST ? small : plain;
  before += data.length; after += best.length;
  console.log(`${path.relative(dir, file).padEnd(24)} ${String(data.length).padStart(9)} → ${String(best.length).padStart(9)}${packed ? '  (is packed)' : ''}`);
  if ((args.write || args.unpack) && !best.equals(data)) { fs.writeFileSync(`${file}.new`, best); fs.renameSync(`${file}.new`, file); }
}
if (!args.dir) {
  const world = path.join(ROOT, 'pilot/assets/world'), names = fs.readdirSync(world).filter((n) => LAYERS.test(n)).sort(), parts = names.map((n) => fs.readFileSync(path.join(world, n))), list = {};
  let at = 0;
  names.forEach((n, i) => { list[`pilot/assets/world/${n}`] = [at, parts[i].length]; at += parts[i].length; });
  console.log(`layers.pack: ${names.length} pictures, ${(at / 1e6).toFixed(2)} MB`);
  const head = '// Small pictures that travel together in one file. Written by pilot/tools/pack.mjs --write; null: every picture is fetched on its own.\n', file = path.join(world, 'layers.pack');
  if (args.write && !args.single) { fs.writeFileSync(file, Buffer.concat(parts)); fs.writeFileSync(path.join(ROOT, 'pilot/src/pack.js'), `${head}export const PACK = { file: 'pilot/assets/world/layers.pack', list: {\n${Object.entries(list).map(([k, v]) => `  '${k}': [${v}],`).join('\n')}\n} };\n`); }
  if (args.unpack || (args.write && args.single)) { fs.rmSync(file, { force: true }); fs.writeFileSync(path.join(ROOT, 'pilot/src/pack.js'), `${head}export const PACK = null;\n`); }
}
console.log(`${(before / 1e6).toFixed(2)} → ${(after / 1e6).toFixed(2)} MB${args.write || args.unpack ? '' : ' (nothing written)'}`);
