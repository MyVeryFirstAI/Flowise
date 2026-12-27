// x.mjs script.js out [--quality ..] [--hero] [--beat] [--size WxH] [--dpr] [--url k=v&..] : opens kapitel1.html and hands page over to a scenario
import { openPilot, parseArgs } from 'REPO/games/glutpfad/pilot/tools/lib.mjs';
import fs from 'node:fs';
const [,, script, out] = process.argv, args = parseArgs(process.argv.slice(4));
fs.mkdirSync(out, { recursive: true });
const [w, h] = (args.size ?? '844x390').split('x').map(Number);
const mod = await import(script);
const o = { file: 'kapitel1.html', viewport: { width: w, height: h }, mobile: !args.desktop, dpr: Number(args.dpr ?? 1), timeout: 240000, query: { quality: args.quality ?? 'high', hero: args.hero ?? 'human', beat: args.beat ?? 5, ...Object.fromEntries(new URLSearchParams(args.url ?? '')) }, ...(mod.options ?? {}) };
const s = await openPilot(o);
try {
  const shot = async (name) => s.page.screenshot({ path: `${out}/${name}.png`, timeout: 90000 });
  await mod.default(s, { args, shot, out });
  const e = [...new Set(s.errors)]; if (e.length) console.log('ERRORS', e.slice(0, 6).join('\n').slice(0, 3000));
  const wn = [...new Set(s.warnings)].filter((x) => !/KHR_parallel/.test(x)); if (wn.length) console.log('warnings', wn.slice(0, 8).join('\n').slice(0, 2000));
} catch (err) { console.log('FAILED', err.stack.slice(0, 2000), s.errors.slice(0, 3)); } finally { await s.close(); }
process.exit(0);
