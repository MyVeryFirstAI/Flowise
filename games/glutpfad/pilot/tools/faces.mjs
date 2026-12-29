// The small pictures of the realistic figures (pilot/assets/faces): photographs of the bodies themselves. Run again after a body
// changed; without a file the page takes a picture itself as soon as the body is loaded, but the choice of hero would have none.
//   node pilot/tools/faces.mjs [--only elf,dwarf] [--out dir] [--assets dir] [--sheet x.png]
import fs from 'node:fs';
import path from 'node:path';
import { openPilot, outPath, parseArgs, ROOT } from './lib.mjs';

const args = parseArgs(), dir = path.resolve(ROOT, args.out ?? 'pilot/assets/faces'), want = args.only?.split(',');
const FACES = ['elf', 'dwarf', 'human', 'halfling', 'villager_elder', 'villager_eldress', 'villager_f', 'villager_m', 'haeuptling', 'ranger', 'moormutter', 'varga', 'dwarf_smith'], HEROES = { elf: { turn: -0.35, zoom: 0.86 }, dwarf: { turn: -0.35, zoom: 0.8 }, human: { turn: -0.35, zoom: 0.86 } };
/** Certain people among those who share a body: picture → [body, name in the story]. */
const PEOPLE = { gerda: ['villager_f', 'gerda'], arnt: ['ranger_m'], rupp: ['raeuber', 'rupp'], tamme: ['raeuber', 'tamme'], hanne: ['raeuber_schuetze', 'hanne'] };
fs.mkdirSync(dir, { recursive: true });
const s = await openPilot({ file: 'kapitel1.html', viewport: { width: 320, height: 160 }, timeout: 240000, query: { quality: 'high', ...(args.assets ? { assets: args.assets } : {}) } });
const shots = [];
try {
  const save = async (id, name, o, w, h, q) => {
    const url = await s.page.evaluate(async ([id, o, w, h, q]) => {
      const [{ realPortrait }, { prepareCharacter }, { vary }] = await Promise.all([import('./pilot/src/portrait.js'), import('./pilot/src/realCharacter.js'), import('./pilot/src/variety.js')]);
      if (!(await prepareCharacter(id))) return null;
      realPortrait(id, { width: 96, height: 96, ...o }); await new Promise((r) => setTimeout(r, 2500));       // the programs of the hair are ready a moment later: the first picture would be bald
      const big = realPortrait(id, { width: w * 3, height: h * 3, ...o, vary: (hero) => vary(hero, o.who) });
      if (!big) return null;
      const mid = document.createElement('canvas'), c = document.createElement('canvas'), x = mid.getContext('2d'), y = c.getContext('2d');
      mid.width = w * 1.5; mid.height = h * 1.5; x.imageSmoothingQuality = 'high'; x.drawImage(big, 0, 0, mid.width, mid.height);
      c.width = w; c.height = h; y.imageSmoothingQuality = 'high'; y.drawImage(mid, 0, 0, w, h);
      return c.toDataURL('image/webp', q);
    }, [id, o, w, h, q]);
    if (!url) { console.log(`${id}: no body yet`); return; }
    const data = Buffer.from(url.split(',')[1], 'base64'), file = path.join(dir, `${name}.webp`);
    fs.writeFileSync(file, data); shots.push(url); console.log(`${file}  ${data.length} bytes`);
  };
  for (const id of FACES) if (!want || want.includes(id)) await save(id, id, { face: true }, 144, 144, 0.84);
  for (const [name, [id, who]] of Object.entries(PEOPLE)) if (!want || want.includes(name)) await save(id, name, { face: true, who }, 144, 144, 0.84);
  for (const [id, o] of Object.entries(HEROES)) if (!want || want.includes(id)) await save(id, `hero_${id}`, { clear: true, ...o }, 340, 440, 0.88);
  if (args.sheet) { await s.page.evaluate((list) => { document.body.innerHTML = `<div style="background:#2b2723;display:flex;flex-wrap:wrap;align-items:start;gap:8px">${list.map((u) => `<img src="${u}" >`).join('')}</div>`; }, shots); await s.page.setViewportSize({ width: 1330, height: 700 }); await s.page.screenshot({ path: outPath(args.sheet) }); }
  const errors = s.errors.filter((e) => !/404/.test(e));
  if (errors.length) console.log(errors.slice(0, 5).join('\n').slice(0, 2500));
} finally { await s.close(); }
