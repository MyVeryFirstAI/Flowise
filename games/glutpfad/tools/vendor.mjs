// Rebuilds vendor/three.min.js (single-file minified ESM build of three.js) from node_modules.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await build({
  entryPoints: [path.join(root, 'node_modules/three/build/three.module.js')],
  bundle: true, minify: true, format: 'esm', target: 'es2020',
  outfile: path.join(root, 'vendor/three.min.js'),
  legalComments: 'inline',
});
console.log('vendor/three.min.js written');
