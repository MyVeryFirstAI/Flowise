// Builds contact sheets from dev/out/render-<prefix>*.png:  node tools/dev-render-sheet.mjs <prefix> [columns] [--port 8102]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dev', 'out');
const args = process.argv.slice(2);
const prefix = args[0] ?? 'env', cols = Number(args[1] ?? 3);
const portAt = args.indexOf('--port'), port = portAt >= 0 ? args[portAt + 1] : '8102';
const files = fs.readdirSync(out).filter((f) => f.startsWith(`render-${prefix}`) && f.endsWith('.png') && !f.includes('sheet')).sort();
const w = 480, h = 270, perSheet = cols * 4;
const browser = await chromium.launch();
for (let s = 0; s * perSheet < files.length; s++) {
  const part = files.slice(s * perSheet, (s + 1) * perSheet);
  const rows = Math.ceil(part.length / cols);
  const page = await browser.newPage({ viewport: { width: cols * w, height: rows * h } });
  const cells = part.map((f) => `<figure><img src="http://localhost:${port}/dev/out/${f}"><figcaption>${f.replace('render-', '').replace('.png', '')}</figcaption></figure>`).join('');
  await page.setContent(`<style>body{margin:0;background:#000;display:grid;grid-template-columns:repeat(${cols},${w}px)}
    figure{margin:0;position:relative;width:${w}px;height:${h}px}img{width:100%;height:100%;display:block}
    figcaption{position:absolute;left:6px;top:4px;color:#fff;font:13px monospace;text-shadow:0 0 3px #000,0 0 3px #000}</style>${cells}`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  const name = `render-sheet-${prefix}-${s + 1}.png`;
  await page.screenshot({ path: path.join(out, name) });
  console.log(name, part.length);
  await page.close();
}
await browser.close();
