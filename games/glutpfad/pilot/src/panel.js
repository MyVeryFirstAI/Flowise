// The page's own controls over the game picture: look switch, calling foes, close-up, numbers and quality, the curtain
// between two looks and the split picture. Plain DOM inside #pilot, which lies in the turned stage like the game's HUD.
import { toStage } from '../../src/core/stage.js';

const make = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const thousands = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 2 })} Mio.` : `${Math.round(n / 1000)} Tsd.`);

export function createPanel(root, on) {
  const button = (text, cls, fn, title) => {
    const b = make('button', cls, text);
    b.type = 'button';
    if (title) b.title = title;
    b.addEventListener('click', () => { b.blur(); fn(); });
    return b;
  };

  // look switch
  const looks = { old: button('Bisher', 'pl-look', () => on.look('old')), real: button('Realistisch', 'pl-look', () => on.look('real')),
    split: button('Geteilt', 'pl-look', () => on.look('split'), 'Standbild: links bisher, rechts realistisch') };
  const wait = make('div', 'pl-wait'), waitText = make('span', ''), waitBar = make('i', '');
  wait.append(waitText, waitBar);
  wait.hidden = true;
  const choose = make('div', 'pl-switch', looks.old, looks.real, looks.split);
  choose.setAttribute('role', 'group'); choose.setAttribute('aria-label', 'Grafik wählen');

  const info = button('…', 'pl-info', () => toggle(), 'Leistung und Qualität');
  const top = make('div', 'pl-top', choose, info, wait);
  const side = make('div', 'pl-side', button('Gegner rufen', 'pl-act', on.foes), button('Nahaufnahme', 'pl-act', on.closeup), button('Bild frei', 'pl-act', () => bare(true), 'Alle Anzeigen ausblenden, ein Tipp holt sie zurück'));
  // On a phone these buttons cover a good part of the picture: a while after the last touch only "Mehr …" and the numbers are left (pilot.css).
  let foldT = 0;
  const unfold = (first) => { root.classList.remove('is-folded'); clearTimeout(foldT); foldT = setTimeout(() => root.classList.toggle('is-folded', card.hidden && wait.hidden), first === true ? 14000 : 9000); };
  side.append(button('Mehr …', 'pl-act pl-unfold', unfold, 'Ansicht wechseln, Gegner rufen, Nahaufnahme'));

  // the picture alone, until the next tap or key
  const veil = make('div', 'pl-veil');
  veil.hidden = true;
  const bare = (on) => { veil.hidden = !on; document.body.classList.toggle('is-bare', on); if (on) toggle(false); };
  veil.addEventListener('pointerup', () => bare(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !veil.hidden) { e.stopPropagation(); bare(false); } }, true);

  // numbers and quality
  const rows = {};
  const list = make('dl', 'pl-list');
  for (const [key, name] of [['fps', 'Bilder pro Sekunde'], ['gpu', 'Rechenzeit der Grafik'], ['tri', 'Dreiecke'], ['calls', 'Zeichenaufrufe'], ['mb', 'Geladene Grafikdaten'], ['size', 'Bildauflösung']]) {
    rows[key] = make('dd', '', '–');
    const label = make('dt', '', name);
    list.append(label, rows[key]);
    if (key === 'gpu') rows.gpuLabel = label;
  }
  rows.gpu.hidden = rows.gpuLabel.hidden = true;            // only browsers with a clock for the graphics chip show it
  const tiers = {};
  const choice = make('div', 'pl-tiers');
  for (const [key, name] of [['auto', 'Auto'], ['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch'], ['ultra', 'Ultra']]) choice.append(tiers[key] = button(name, 'pl-tier', () => on.quality(key)));
  const sources = make('div', 'pl-sources');
  sources.hidden = true;
  for (const line of ['Scans von Boden, Stein, Pflanzen, Stoffen und Himmel: Poly Haven (polyhaven.com), CC0 1.0.', 'Körperdaten und Hautbilder als Grundlage der Figuren: MakeHuman, MPFB und das Paket ara3d-data, CC0 1.0. Kleidung, Haare, Bemalung und Effekte sind eigene Arbeit.',
    'Bewegungen nach Aufnahmen der CMU Motion Capture Database: The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.',
    'Programmbibliothek: three.js r188, MIT-Lizenz, © 2010–2026 three.js authors.', 'Vollständige Liste: pilot/CREDITS.md']) sources.append(make('p', '', line));
  const card = make('div', 'pl-card', list, make('p', 'pl-cap', 'Qualität (Realistisch)'), choice, button('Quellen', 'pl-more', () => { const on = sources.hidden; sources.hidden = !on; for (const e of card.children) if (e !== sources && !e.classList.contains('pl-more')) e.hidden = on; }), sources);
  card.hidden = true;
  const toggle = (show = card.hidden) => { card.hidden = !show; info.classList.toggle('is-on', show); unfold(); };

  // close-up
  const who = make('span', 'pl-who');
  const pad = make('div', 'pl-pad');
  const shot = make('div', 'pl-shot', pad, make('div', 'pl-shotbar', button('Zurück', 'pl-act', on.leave), who, button('Nah / Ganz', 'pl-act', on.zoom), button('Weiter', 'pl-act is-main', on.next)));
  shot.hidden = true;

  // split picture
  const canvas = make('canvas', 'pl-old'), line = make('div', 'pl-line', make('b', '', '‹ ›')), split = make('div', 'pl-split', canvas, line, make('em', 'is-left', 'Bisher'), make('em', 'is-right', 'Realistisch'));
  split.hidden = true;
  let at = 0.5;
  const place = (x) => { at = Math.min(0.97, Math.max(0.03, x)); canvas.style.clipPath = `inset(0 ${(100 - at * 100).toFixed(2)}% 0 0)`; line.style.left = `${(at * 100).toFixed(2)}%`; };

  const noteText = make('span', ''), again = button('', 'pl-again', () => { note.classList.remove('is-on'); const go = answer; answer = null; go?.(); }), later = button('Später', 'pl-later', () => note.classList.remove('is-on')), note = make('div', 'pl-note', noteText, make('div', 'pl-noteask', again, later)), curtain = make('div', 'pl-curtain');
  note.setAttribute('role', 'status');
  let noteT = 0, answer = null;

  /** Drag with one finger; a press without movement is a tap. */
  function draggable(node, move, tap) {
    let id = null, x = 0, y = 0, far = 0;
    const p = { x: 0, y: 0 };
    node.addEventListener('pointerdown', (e) => { id = e.pointerId; toStage(e.clientX, e.clientY, p); x = p.x; y = p.y; far = 0; node.setPointerCapture?.(id); if (!tap) move(0, 0, p.x); });
    node.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; toStage(e.clientX, e.clientY, p); far += Math.abs(p.x - x) + Math.abs(p.y - y); move(p.x - x, p.y - y, p.x); x = p.x; y = p.y; });
    const end = (e) => { if (e.pointerId !== id) return; id = null; if (tap && far < 8 && e.type === 'pointerup') tap(); };
    node.addEventListener('pointerup', end); node.addEventListener('pointercancel', end);
  }
  draggable(pad, (dx, dy) => on.drag(dx, dy), on.next);
  draggable(split, (dx, dy, x) => place(x / Math.max(1, root.clientWidth)));

  root.append(split, shot, side, top, card, note, curtain, veil);
  // The game's touch controls must not feel what happens here.
  for (const type of ['pointerdown', 'touchstart', 'mousedown', 'wheel']) root.addEventListener(type, (e) => { if (e.target !== root) e.stopPropagation(); }, { passive: true });
  for (const part of [top, side]) part.addEventListener('pointerdown', unfold, { passive: true });
  place(0.5);

  return {
    /** The page is ready: from now on the buttons may fold away. */
    ready() { unfold(true); },
    look(look) { for (const key in looks) { looks[key].classList.toggle('is-on', key === look); looks[key].setAttribute('aria-pressed', String(key === look)); } root.dataset.look = look; },
    loading(text, share = 0) { wait.hidden = text === null; if (text !== null) { waitText.textContent = `Lädt ${text}`; waitBar.style.transform = `scaleX(${Math.min(1, share).toFixed(3)})`; } },
    /** Black in or out. @returns {Promise<void>} */
    curtain(on) { curtain.classList.toggle('is-on', on); return new Promise((resolve) => { setTimeout(resolve, on ? 230 : 260); }); },
    /** A short message; with `ask` (text of a button that runs `go`) it waits for an answer. */
    note(text, ask = '', go = null) {
      noteText.textContent = text; again.textContent = ask; again.hidden = later.hidden = !ask; answer = go;
      note.classList.add('is-on'); clearTimeout(noteT);
      if (!ask) noteT = setTimeout(() => note.classList.remove('is-on'), 5200);
    },
    /** Milo's picture for the party frame, shown in the realistic look only (null: the drawn one stays). */
    portrait(canvas) { const frame = document.querySelector('.gp-milo__portrait'); if (canvas && frame) { frame.querySelector('canvas')?.remove(); frame.append(canvas); frame.classList.add('has-photo'); } },
    closeup(open, name = '') { shot.hidden = !open; who.textContent = name; root.classList.toggle('is-shot', open); document.body.classList.toggle('is-closeup', open); if (open) toggle(false); },
    quality(mode, tier) { for (const key in tiers) { tiers[key].classList.toggle('is-on', key === mode); tiers[key].classList.toggle('is-now', mode === 'auto' && key === tier); } },
    stats(n) {
      const fps = n.fps === null ? n.state ?? '…' : `${n.fps} FPS`;
      info.textContent = `${fps} · ${n.tier}`;
      rows.fps.textContent = n.fps === null ? n.state ?? 'wird gemessen …' : `${n.fps} (Mittel über 3 s)`;
      rows.tri.textContent = thousands(n.triangles); rows.calls.textContent = String(n.calls);
      rows.mb.textContent = `${(n.bytes / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
      rows.gpu.hidden = rows.gpuLabel.hidden = !(n.gpu > 0);
      if (n.gpu > 0) { const spare = 1000 / 60 - n.gpu, ms = (x) => x.toLocaleString('de-DE', { maximumFractionDigits: 1 }); rows.gpu.textContent = `${ms(n.gpu)} ms · ${spare > 0 ? `Reserve ${ms(spare)} ms` : 'keine Reserve'}`; }
      rows.size.textContent = `${n.width} × ${n.height}`;
    },
    /** Take the canvas' present picture as the left half (null removes it). Call right after drawing. */
    splitPicture(source) {
      split.hidden = !source; root.classList.toggle('is-split', !!source); document.body.classList.toggle('is-splitpic', !!source);
      if (!source) { canvas.width = canvas.height = 1; return; }
      canvas.width = source.width; canvas.height = source.height;
      canvas.getContext('2d').drawImage(source, 0, 0);
      place(0.5); toggle(false);
    },
  };
}
