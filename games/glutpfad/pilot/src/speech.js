// People who speak: the mouth follows the letters of the German line, brows, eyes, head and hands go with it, whoever is meant looks
// up and listens, and nobody goes on chewing when the line has ended. Also the deeds of chapter 1 that the game only tells about.
//   installActing()                                     hooks all of this to the game; updateBodies() does so by itself, a second call is harmless
//   speak(actor, text, seconds, { mood, to, loud })      returns { stop() }; works without installActing(), too
//   hush(actor)                                          shut the mouth now
//   setMood(actor, 'grief' | null, seconds)              a face without words
// A line may bring its own `mood`; without one MOODS_CH01 and the words themselves decide.
// Needs of the bodies: morphs mouthOpen, mouthWide, mouthRound, browUp, browDown, smile, fear, blink (each may be missing), motion.js.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { resolveText } from '../../src/core/util.js';
import { everyFrame, liftUp } from './realCharacter.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ── from letters to shapes ──────────────────────────────────────────────────────────────────────────────────────────
// Shape: [open, wide, round, share of time]. German is written nearly as it is spoken, so the letters will do.

const SHAPES = {
  aː: [0.78, 0.12, 0, 1.5], a: [0.66, 0.15, 0, 1], eː: [0.36, 0.55, 0, 1.4], e: [0.42, 0.38, 0, 0.95], ə: [0.24, 0.14, 0, 0.6], iː: [0.22, 0.78, 0, 1.35], i: [0.26, 0.6, 0, 0.8],
  oː: [0.42, 0, 0.72, 1.5], o: [0.5, 0, 0.5, 0.95], uː: [0.2, 0, 0.95, 1.4], u: [0.26, 0, 0.75, 0.85], ä: [0.5, 0.4, 0, 1.15], ö: [0.36, 0, 0.68, 1.2], ü: [0.2, 0, 0.88, 1.15],
  m: [0, 0.02, 0, 0.8], f: [0.07, 0.16, 0, 0.75], ʃ: [0.16, 0, 0.58, 0.95], s: [0.1, 0.36, 0, 0.75], t: [0.17, 0.18, 0, 0.5], l: [0.27, 0.12, 0, 0.6], k: [0.26, 0.08, 0, 0.6], r: [0.3, 0.04, 0.06, 0.5], h: [0.32, 0.1, 0, 0.4], j: [0.18, 0.5, 0, 0.5],
};
const PAIRS = { sch: ['ʃ'], tsch: ['t', 'ʃ'], äu: ['o', 'ü'], eu: ['o', 'ü'], ei: ['a', 'i'], ai: ['a', 'i'], au: ['a', 'u'], ie: ['iː'], ah: ['aː'], eh: ['eː'], ih: ['iː'], oh: ['oː'], uh: ['uː'], äh: ['ä'], öh: ['ö'], üh: ['ü'], aa: ['aː'], ee: ['eː'], oo: ['oː'],
  ch: ['k'], ck: ['k'], ng: ['k'], nk: ['k'], ph: ['f'], pf: ['m', 'f'], qu: ['k', 'f'], st: ['ʃ', 't'], sp: ['ʃ', 'm'], th: ['t'], tz: ['t', 's'], dt: ['t'], mb: ['m'], mp: ['m'] };
const LETTER = { b: 'm', p: 'm', m: 'm', f: 'f', v: 'f', w: 'f', s: 's', ß: 's', z: 's', c: 'k', x: 'k', d: 't', t: 't', n: 't', l: 'l', g: 'k', k: 'k', q: 'k', r: 'r', h: 'h', j: 'j', y: 'ü' };
const VOWEL = /[aeiouäöüy]/;
const PAUSE = { ',': 0.17, ';': 0.26, ':': 0.28, '.': 0.42, '!': 0.4, '?': 0.46, '…': 0.55, '–': 0.3 };
const RATE = 0.072;                                          // seconds of an ordinary sound at an easy pace

/** A word as sounds; the first syllable carries the weight, endings are swallowed. */
function sounds(word) {
  const w = word.toLowerCase(), out = [], prefix = /^(ge|be|ver|er|zer|ent)(?=[^aeiouäöü]{0,3}[aeiouäöü]..)/.exec(w)?.[0].length ?? 0;
  let stress = false;
  for (let i = 0; i < w.length;) {
    let used = null, n = 1;
    for (const len of [4, 3, 2]) { const p = PAIRS[w.slice(i, i + len)]; if (p && !((w.slice(i, i + len) === 'st' || w.slice(i, i + len) === 'sp') && i > prefix)) { used = p; n = len; break; } }
    const c = w[i];
    if (!used) {
      if (VOWEL.test(c)) {
        const rest = w.slice(i + 1), end = c === 'e' && i > 0 && out.length && /^(|[nmrlst]|n[dst]?|rn|st|ts?)$/.test(rest) && stress;
        const open = /^[^aeiouäöüy][aeiouäöüy]/.test(rest) || rest === '';                // one consonant only: the vowel is long
        used = [end || (i < prefix && c === 'e') ? 'ə' : open && c + 'ː' in SHAPES ? `${c}ː` : c === 'y' ? 'ü' : c];
      } else used = LETTER[c] ? [LETTER[c]] : [];
      if (c === w[i + 1] && !VOWEL.test(c)) n = 2;
    }
    for (const s of used) {
      const vowel = 'aeiouäöüə'.includes(s[0]), main = vowel && s !== 'ə' && !stress && i >= prefix;
      if (main) stress = true;
      out.push({ s, main });
    }
    i += n;
  }
  return out;
}

/** The whole line as a list of { t, open, wide, round, main } with the time each shape is reached; scaled to `seconds`. */
export function score(text, seconds = 0, pace = 1) {
  const keys = [], beats = [], words = text.replace(/[„“"»«()*]/g, '').replace(/\.{3}/g, '…').split(/\s+/).filter(Boolean);
  let t = 0.1;
  keys.push({ t: 0, open: 0, wide: 0, round: 0 });
  words.forEach((raw, k) => {
    const word = raw.replace(/[^\p{L}]/gu, ''), stop = PAUSE[raw.at(-1)] ?? 0, loud = word.length > 2 && word === word.toUpperCase() ? 1.35 : 1;
    const weight = /^(der|die|das|ein|eine|einen|und|in|im|ist|zu|es|er|sie|ich|du|am|an|auf|den|dem|mit|so|wo|da)$/i.test(word) ? 0.86 : 1.04;
    for (const { s, main } of sounds(word)) {
      const [open, wide, round, share] = SHAPES[s], d = RATE * share * weight * (main ? 1.18 * loud : 1), amp = (main ? 1.1 : 0.88) * loud;
      keys.push({ t: t + d * 0.45, open: open * amp, wide, round, shut: s === 'm' });
      if (main && (word[0] !== word[0].toLowerCase() || k % 3 === 0)) beats.push({ t, s: loud * (word.length > 5 ? 1 : 0.7) });
      t += d;
    }
    t += 0.018;
    if (stop && k < words.length - 1) { keys.push({ t: t + 0.05, open: 0.05, wide: 0, round: 0, rest: true }); keys.push({ t: t + stop - 0.09, open: 0.1, wide: 0, round: 0, rest: true, breath: stop > 0.35 }); t += stop; }
  });
  keys.push({ t: t + 0.09, open: 0, wide: 0, round: 0, end: true });
  const own = t + 0.12;
  // Speech is not stretched like rubber: a little faster or slower, and whoever has more time simply stops earlier.
  const k = seconds > 0 ? clamp(seconds / own, 0.62, Math.max(1.16, pace)) : pace;
  for (const e of keys) e.t *= k;
  for (const b of beats) b.t *= k;
  return { keys, beats, dur: own * k };
}

// ── moods ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// lid: how far the lids hang, lids: how rarely one blinks, back / head: degrees of bending, energy: how much the hands say, loud: how wide the mouth opens, look: how readily the eyes meet

const MOODS = {
  calm: { browUp: 0.05, browDown: 0, smile: 0, fear: 0, lid: 0, lids: 1, back: 0, head: 0, energy: 0.5, loud: 1, ease: 1, look: 0.8 },
  warm: { browUp: 0.18, browDown: 0, smile: 0.42, fear: 0, lid: 0.1, lids: 1, back: 2, head: -2, energy: 0.45, loud: 0.95, ease: 1, look: 1 },
  humour: { browUp: 0.3, browDown: 0, smile: 0.5, fear: 0, lid: 0.06, lids: 0.9, back: -2, head: -4, energy: 0.8, loud: 1.05, ease: 1, look: 0.9 },
  dry: { browUp: 0.12, browDown: 0.2, smile: 0.16, fear: 0, lid: 0.2, lids: 1.3, back: 0, head: 1, energy: 0.35, loud: 0.85, ease: 0.7, look: 0.8 },
  fear: { browUp: 0.7, browDown: 0.1, smile: -0.2, fear: 0.85, lid: -0.35, lids: 0.6, back: 5, head: -3, energy: 0.75, loud: 1.1, ease: 0, look: 0.45 },
  worry: { browUp: 0.55, browDown: 0.25, smile: -0.15, fear: 0.3, lid: 0, lids: 0.8, back: 4, head: 3, energy: 0.45, loud: 0.9, ease: 0, look: 0.7 },
  grief: { browUp: 1.0, browDown: 0.3, smile: -0.75, fear: 0.12, lid: 0.42, lids: 0.7, back: 7, head: 12, energy: 0.12, loud: 0.62, ease: 0, look: 0.12 },
  tender: { browUp: 0.55, browDown: 0.06, smile: 0.10, fear: 0, lid: 0.22, lids: 1.1, back: 3, head: 3, energy: 0.25, loud: 0.85, ease: 0.6, look: 1 },
  stern: { browUp: 0, browDown: 0.55, smile: -0.12, fear: 0, lid: 0.08, lids: 1.4, back: -2, head: 2, energy: 0.6, loud: 1.05, ease: 0, look: 1 },
  urgent: { browUp: 0.35, browDown: 0.4, smile: -0.1, fear: 0.25, lid: -0.2, lids: 0.8, back: 5, head: -2, energy: 1, loud: 1.2, ease: 0, look: 0.9 },
  awe: { browUp: 0.8, browDown: 0, smile: 0.12, fear: 0.1, lid: -0.3, lids: 1.3, back: -1, head: -5, energy: 0.25, loud: 0.8, ease: 0.5, look: 0.5 },
  tired: { browUp: 0.3, browDown: 0.08, smile: 0.12, fear: 0, lid: 0.28, lids: 1.5, back: 6, head: 5, energy: 0.3, loud: 0.75, ease: 0.6, look: 0.8 },
  menace: { browUp: 0, browDown: 0.9, smile: 0.25, fear: 0, lid: 0, lids: 2, back: 6, head: -6, energy: 0.9, loud: 1.35, ease: 0, look: 1 },
};
const PACE = { tired: 1.2, grief: 1.25, awe: 1.12, worry: 1.04, warm: 1.06, urgent: 0.92, fear: 0.94, menace: 1.15 };
const BY_WHO = { veit: 'tired', henna: 'stern', grete: 'warm', jost: 'humour', haeuptling: 'menace', tuer: 'worry', irla: 'dry', moormutter: 'grief', gerda: 'dry', faehrtensucher: 'calm', rupp: 'worry', tamme: 'humour', hanne: 'dry', varga: 'stern', borgrim: 'stern' };
/** Lines of chapter 1 whose words do not betray how they are meant: beginning of the line → mood. */
const MOODS_CH01 = [
  ['Nicht erschrecken', 'worry'], ['Veit schickt mich', 'urgent'], ['Es sind kleine graue', 'fear'], ['Da vorn ist der Heuacker', 'calm'], ['Zu! Die haben', 'fear'], ['Wir wollten nie', 'worry'], ['Morgen ist Lampenfest', 'grief'], ['Die Kerzen in', 'awe'],
  ['Das sehe ich', 'dry'], ['Eine Laterne, die', 'humour'], ['Eine kalte Laterne', 'dry'], ['Ich gehe seit Tagen', 'calm'], ['Ich wollte ein Bett', 'humour'], ['Solche Asche', 'worry'], ['Zersprungen', 'dry'], ['Kein Blut', 'worry'], ['Gebrannter Lehm', 'worry'],
  ['Moment. Euer', 'humour'], ['Der Hebel', 'dry'], ['Milo Distelkamm', 'stern'], ['Eine mehr als', 'dry'], ['Aber geht zuerst', 'worry'], ['Das sagt er seit', 'dry'], ['Ja. Geh trotzdem', 'worry'], ['Da bist du ja', 'warm'], ['Schau in die Schale', 'tired'], ['Dann nimm du sie', 'worry'],
  ['Mir würde sie', 'warm'], ['Das war doch nur Harz', 'worry'], ['Eben.', 'warm'], ['Bring sie auf', 'stern'], ['Die Fahlen laufen', 'calm'], ['Und dann kommst', 'worry'], ['Holz liegt oben', 'warm'], ['Ja, Veit', 'grief'], ['Ich schließe nur', 'warm'], ['Er hat den Riegel', 'grief'],
  ['Ich habe einmal', 'warm'], ['Komm, Kleiner', 'warm'], ['Nicht umdrehen', 'warm'], ['Milo! Du lebst', 'humour'], ['Grete. Es sind', 'urgent'], ['Es ist ein guter', 'dry'], ['Nehmt den Holunder', 'humour'], ['Da unten, das', 'fear'], ['Ich habe es auch', 'grief'], ['Ich weiß, Kleiner', 'grief'],
  ['Er hat uns den Weg', 'grief'], ['Er wollte doch nur', 'grief'], ['Setz dich', 'tender'], ['Heul ruhig', 'tender'], ['Ich könnte jetzt', 'tender'], ['Das grobe Holz', 'grief'], ['Voll nasser', 'dry'], ['Dann feg', 'humour'], ['Du räumst', 'calm'], ['Fertig!', 'fear'], ['Sie sind überall', 'fear'],
  ['Mir wäre eine', 'fear'], ['Die Schale hängt', 'worry'], ['Dann steig', 'warm'], ['Du bittest eine', 'humour'], ['Auf meine Schultern', 'humour'], ['Das Grobe zuerst', 'awe'], ['Es brennt. Fünfzig', 'awe'], ['Sieben Wachfeuer', 'stern'], ['Das letzte heißt', 'stern'], ['Warum schauen', 'worry'],
  ['Oh. Nein.', 'fear'], ['Dann putzt du', 'warm'], ['Du trägst, ich', 'humour'], ['Mit so etwas', 'warm'], ['Ich war im Lampenhaus', 'grief'], ['Sein Hut', 'grief'], ['Sie war noch warm', 'grief'], ['Der Hut ist mir', 'grief'], ['Ihm auch', 'warm'],
];

/** The same for chapter 2. */
const MOODS_CH02 = [
  ['Fast niemand', 'dry'], ['Sie wird kleiner', 'worry'], ['Dann ist sie hungrig', 'calm'], ['Dann füttere sie', 'warm'], ['Was braucht sie', 'humour'], ['Harz. Aber nur', 'grief'], ['Und man muss sie fragen', 'stern'],
  ['Hast du das gehört', 'awe'], ['Was erlischt, spricht', 'tender'], ['Im Berg hallt', 'dry'], ['Ich habe davon gelesen', 'worry'], ['Dann war das mal', 'grief'], ['Die Wärme lockt', 'calm'], ['Vor dir haben die Angst', 'humour'], ['Sie meiden die Laterne', 'calm'],
  ['Die hier ist einfach', 'warm'], ['Ihr Harz sitzt', 'worry'], ['Sing. Um den', 'calm'], ['Sing du', 'warm'], ['Sing leise', 'calm'], ['Das kenne ich', 'grief'],
  ['Das ist Veit', 'grief'], ['Er fragt immer', 'grief'], ['Antworte ihm', 'tender'], ['Na los, Kleiner', 'tender'], ['Dann solltest du ihm', 'tender'], ['Gekürzt, Veit', 'grief'], ['Wer ist da', 'fear'],
  ['Im Wasser war', 'stern'], ['Wasser, das redet', 'dry'], ['So freundlich', 'stern'], ['Meine Arme', 'worry'], ['Ein bisschen', 'tired'],
  ['Für eine Pilzpfanne', 'warm'], ['Die leuchten', 'dry'], ['Was leuchtet', 'humour'], ['Sie leuchten', 'dry'], ['Dann eben Butter', 'humour'], ['Sag mal. Du', 'worry'], ['Ich hielt Wache', 'grief'], ['In Tiefenhall', 'grief'], ['Ich war Offizier', 'grief'],
  ['Und als du', 'worry'], ['Das klingt doch', 'warm'], ['Dafür konntest', 'tender'], ['Da fielen die', 'grief'], ['Gehen ist leicht', 'worry'], ['Das sagen alle', 'tired'], ['Einmal im Jahr', 'tender'], ['Am Hammerfest', 'humour'], ['Auf der Mauer', 'warm'], ['Drei Stunden?', 'humour'],
  ['Konnte man', 'humour'], ['Worüber denn', 'warm'], ['Das ist mir auf', 'dry'], ['Nein. Aber er', 'humour'], ['Über alles', 'tender'], ['Veit hätte dich', 'tender'],
  ['Drei Steine', 'calm'], ['Ein Wegstein lässt', 'calm'], ['Bei uns hat', 'dry'], ['Statt eines', 'awe'], ['Das war dreimal', 'grief'], ['Der Wald bewahrt', 'tender'], ['Sag noch mal', 'warm'], ['Und das Loslassen', 'grief'], ['Es geht auf', 'awe'],
  ['Zu viele', 'urgent'], ['Das ist kein Rudel', 'urgent'], ['Hier können wir', 'urgent'], ['Sie sind stehen', 'fear'], ['Weil hier das', 'worry'], ['Weil vorn', 'worry'], ['Weil sie uns', 'stern'], ['Ich hätte gern', 'dry'],
  ['Mond, Blumen', 'fear'], ['Grauzahn. Er', 'grief'], ['Na, Großväter', 'tender'], ['Bleib im Licht', 'stern'], ['Seine Augen', 'grief'], ['Ich lege ihm', 'tender'], ['Das hat noch', 'tender'], ['Du bist mir einer', 'warm'], ['Wir haben kaum', 'tender'],
  ['Hörst du', 'awe'], ['Ja. Ein junger', 'warm'], ['Den Unterschied', 'warm'], ['Der erste seit', 'warm'], ['Da hinten trägt', 'warm'], ['Niemand trägt', 'worry'], ['Der winkt', 'stern'], ['Ein Licht ohne', 'worry'], ['Die arme Seele', 'grief'], ['Moorwacht', 'dry'],
];

/** The same for chapters 3 to 5. */
const MOODS_CH03 = [
  ['Der Boden schmatzt', 'worry'], ['Geh, wo Binsen', 'calm'], ['Bei uns schmatzt', 'humour'], ['Bleib auf den Bohlen', 'dry'], ['Blasen. Da', 'fear'], ['Stehen bleiben! Tropft', 'stern'], ['Wir tropfen', 'dry'], ['Gut. Irla', 'dry'],
  ['Wir suchen den', 'calm'], ['Wir wollen zum', 'humour'], ['Wir müssen zum', 'stern'], ['Siehst du den', 'grief'], ['Das ist ja gleich', 'humour'], ['Durchs Wasser', 'worry'], ['Mein Floß', 'dry'], ['Drei Handvoll', 'calm'],
  ['Natürlich', 'dry'], ['Riecht nach', 'humour'], ['Rein damit', 'urgent'], ['Sie läuft. Auf', 'dry'], ['Ich kann übrigens', 'worry'], ['Kann hier keiner', 'dry'], ['Der Schornstein', 'grief'], ['Wohnt da', 'worry'],
  ['Enten', 'dry'], ['Alle sind', 'grief'], ['Seit wann ist', 'awe'], ['Seit der Nacht', 'grief'], ['Das Seil hängt', 'urgent'], ['Hier endet', 'calm'], ['Der Spruch', 'calm'], ['Das reimt', 'humour'],
  ['Hübsch muss', 'dry'], ['Und das Notfeuer', 'warm'], ['Eine Brücke', 'warm'], ['Der Baumstumpf', 'worry'], ['Seit wann hat', 'humour'], ['Der Dicke hat', 'fear'], ['Das Wasser kommt', 'urgent'], ['Schimpfen', 'urgent'],
  ['Der Damm hält', 'urgent'], ['Meine Hose', 'tired'], ['Zu Hause ist', 'worry'], ['In Glockenhain', 'tender'], ['Ich schwimme', 'humour'], ['Als Rekrut', 'dry'], ['Heute noch', 'worry'], ['Dann gehen wir', 'humour'],
  ['Und du?', 'worry'], ['Wenn es einen', 'tender'], ['Aber in guter', 'warm'], ['Ich habe am zweiten', 'warm'], ['Was hilft', 'worry'], ['Nichts. Man', 'tender'], ['Jemand, der', 'warm'], ['Eine Aufgabe', 'tender'],
  ['Ich mochte nie', 'grief'], ['Schau. Der Nebel', 'awe'], ['Da ist er ja', 'tender'], ['Erst trinkt', 'calm'], ['… zuletzt', 'calm'], ['Hörst du das Gurgeln', 'awe'], ['Die Tür liegt', 'worry'], ['Still. Die', 'stern'],
  ['Wer hat hier', 'worry'], ['Milo. Langsam', 'stern'], ['Kalt ist es', 'grief'], ['Sie … friert', 'grief'], ['Sie war vor', 'grief'], ['Dann machen wir', 'warm'], ['Sie hat also', 'stern'], ['Gebt mir das', 'menace'],
  ['Sie ist nur', 'tender'], ['Dann soll sie', 'tender'], ['Komm, Glühchen', 'tender'], ['So. Das ist', 'tender'], ['Zwei Winter', 'tender'], ['Unser Wächter', 'grief'], ['Die kenne ich', 'dry'], ['Dann hör', 'stern'],
  ['Hier, meine', 'calm'], ['Räuber sind', 'dry'], ['Räuber! Endlich', 'humour'], ['Früher hieß', 'dry'], ['Mein Notfeuer', 'warm'], ['Vorher setze', 'tired'], ['Du sitzt', 'dry'], ['Ein Signal', 'worry'],
  ['So. Jetzt', 'warm'], ['Hier hat jemand', 'awe'], ['Eine Türschwelle', 'grief'], ['Das Haus ist', 'tender'], ['Gutes Fund', 'dry'], ['Tritt trotz', 'tender'],
];
const MOODS_CH04 = [
  ['Räuberpass', 'humour'], ['Namen sind', 'calm'], ['Gänseblümchen', 'humour'], ['Auf den Karten', 'dry'], ['Ein Karren mit', 'worry'], ['Ein Köder', 'stern'], ['Der steht hier', 'dry'], ['Schlampig', 'dry'],
  ['Nicht hauen', 'fear'], ['Du hältst', 'calm'], ['Du haust', 'humour'], ['Wer bildet', 'dry'], ['Ich war Schäfer', 'grief'], ['Hier. Kartoffel', 'tender'], ['… Oben', 'worry'], ['Der Große', 'stern'],
  ['Der Dicke', 'humour'], ['Schläger vorn', 'stern'], ['Gerda Salzig', 'dry'], ['Wehgetan', 'dry'], ['Schlimmer ist', 'worry'], ['Einer mit', 'worry'], ['Sehr nett', 'grief'], ['Ihre Hauptfrau', 'calm'],
  ['Der Hebel ist', 'humour'], ['Halt! Geld', 'fear'], ['Nichts von uns', 'fear'], ['So. Also', 'humour'], ['Tamme. Lass', 'tired'], ['Danke, dass', 'warm'], ['Ein Bolzen', 'dry'], ['Das ist die Räub', 'grief'],
  ['Ein Feuer für', 'grief'], ['Vierzig', 'grief'], ['Das war ich', 'fear'], ['Schluss! Alle', 'stern'], ['Zwanzig Jahre', 'stern'], ['Und du hast', 'calm'], ['Und da hast', 'stern'], ['Ihr hättet', 'stern'],
  ['Gewinne ich', 'menace'], ['Habe ich', 'grief'], ['Verloren ist', 'tired'], ['Wenn die Wach', 'tender'], ['Und das glaubst', 'tired'], ['Dienstags', 'tender'], ['Du gibst', 'grief'], ['Zwerge geben', 'grief'],
  ['Ein Offizier', 'grief'], ['Ein Wolf mit', 'warm'], ['Wer Kindern', 'warm'], ['Ich kannte', 'dry'], ['Hanne, die', 'warm'], ['Wenn euer', 'stern'], ['Dann nehmt', 'grief'], ['Führ deine', 'stern'],
  ['Ich nehm', 'stern'], ['Ich könnte', 'stern'], ['Sie hat es', 'grief'], ['Der Wind kommt', 'urgent'], ['Ein Schrein', 'tired'], ['Sie ist so', 'grief'], ['Ich will nach', 'grief'], ['Erzähl mir', 'tender'],
  ['Na, dann', 'tender'], ['Was wäre', 'tender'], ['Veit würde', 'grief'], ['Ich sage nein', 'grief'], ['Nachts gehe', 'tender'], ['Bei uns schlug', 'tender'], ['Mein Haus', 'grief'], ['Milo. Willst', 'tender'],
  ['Du, Kleiner', 'warm'], ['Herr Distel', 'tender'], ['Was? Es ist', 'tender'], ['Dann bekommst', 'tender'], ['Gut, dann', 'warm'], ['Dann vermerke', 'tender'], ['Der Schrein hat', 'tender'], ['Nur eine', 'tender'],
  ['Du hast die', 'tired'], ['Ich habe alle', 'tender'], ['Klar! Und', 'warm'], ['Die erste, die', 'dry'], ['Schau zurück', 'warm'], ['Sie hält', 'calm'], ['Ha! Und', 'humour'], ['Vorschrift', 'dry'],
  ['Das Lager ist', 'worry'], ['Wer fegt', 'calm'], ['Ordentlich', 'grief'], ['Ich hoffe', 'worry'], ['Ein kaltes', 'fear'], ['Das mit dem', 'fear'], ['Danach. Rücken', 'urgent'], ['Eine Zoll', 'humour'],
  ['Ein kluges', 'dry'], ['Schweine frei', 'humour'], ['Die Schweine', 'dry'], ['Acht kleine', 'tender'], ['Leise. Hier', 'tender'], ['Ach, Amboss', 'grief'], ['Das steht in', 'grief'],
];
const MOODS_CH05 = [
  ['Das Tor steht', 'worry'], ['Das Haupttor', 'urgent'], ['Kein Posten', 'stern'], ['Es regnet', 'dry'], ['Kein Wind', 'worry'], ['Loch? Das', 'humour'], ['Der letzte', 'calm'], ['Du magst', 'warm'],
  ['Dann leuchte', 'warm'], ['Kein Wachs', 'dry'], ['Da drüben', 'fear'], ['Da klebt', 'calm'], ['Wer in dieser', 'dry'], ['Borgrim Kohl', 'warm'], ['Völlige', 'dry'], ['Für die Esse', 'calm'],
  ['Halt. Hinter', 'stern'], ['Wer nagelt', 'urgent'], ['Stehen bleiben', 'stern'], ['Über dem Tor', 'awe'], ['Drei Fass', 'calm'], ['Der Lehrlings', 'humour'], ['Drei leere', 'calm'], ['Ich fürchte', 'fear'],
  ['Links der', 'calm'], ['Sie gehen an', 'awe'], ['Haken an', 'tender'], ['Die Lampenk', 'tender'], ['Eine Nummer', 'calm'], ['Es kommt', 'fear'], ['Halt! Hände', 'menace'], ['Das wird schw', 'humour'],
  ['Hilka?', 'awe'], ['Da ist Feuer', 'awe'], ['Wir wollen zur', 'calm'], ['Ich hätte', 'grief'], ['Wir bringen', 'stern'], ['Vor der Esse', 'tired'], ['Jetzt hortet', 'grief'], ['Ein Hund', 'grief'],
  ['Er trug', 'grief'], ['Ein Posten, den', 'grief'], ['Wer hier ein', 'stern'], ['Einen Koch', 'tender'], ['Genug ges', 'stern'], ['Schnee! Hier', 'awe'], ['Hohl. Nur', 'worry'], ['Die sind hohl', 'humour'],
  ['Das Zeichen', 'worry'], ['Vhar schickt', 'grief'], ['Und?', 'awe'], ['Ich habe den', 'dry'], ['Vhar. So', 'worry'], ['Vhar also', 'worry'], ['Der Haufen', 'fear'], ['Reiz ihn', 'urgent'],
  ['Schicht vorbei', 'grief'], ['Er hat die', 'tender'], ['Die Kohle', 'warm'], ['Treue, für', 'grief'], ['Wir bauen', 'tender'], ['Ein einziges', 'grief'], ['Hört ihr', 'awe'], ['Schicht im', 'warm'],
  ['Weint er', 'worry'], ['Tau. Ich', 'dry'], ['Ruß im', 'tender'], ['Rauch, nehme', 'dry'], ['Der Löffel', 'tender'], ['Verstanden', 'warm'], ['Das leuchtet', 'awe'], ['Wie Tau', 'awe'],
  ['Blauglas', 'warm'], ['Schön. Und', 'dry'], ['Eine Truhe', 'humour'],
];
const BY_CHAPTER = { ch02: MOODS_CH02, ch03: MOODS_CH03, ch04: MOODS_CH04, ch05: MOODS_CH05 };

export function moodOf(line, who, text) {
  if (line?.mood && MOODS[line.mood]) return line.mood;
  for (const [start, mood] of BY_CHAPTER[G.chapter?.id] ?? MOODS_CH01) if (text.startsWith(start)) return mood;
  if (/\b(Hilfe|Vorsicht|Pass auf|schnell|Lauf|Achtung|Hinter dir)\b/i.test(text)) return 'urgent';
  if (/\b(Angst|dunkel|Fahle|kalt)\b/i.test(text) && who === 'milo') return 'fear';
  return BY_WHO[who] ?? 'calm';
}

// ── one voice ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** What a body needs to know about its own words; RealBody calls update() with its own time and reads mouth, mood, brow, away, nod. */
class Voice {
  constructor(body) {
    this.body = body;
    this.mouth = { on: false, open: 0, wide: 0, round: 0 };
    this.mood = { ...MOODS.calm }; this.goal = MOODS.calm; this.goalT = 0;
    this.brow = 0; this.away = { x: 0, y: 0 }; this.nod = { x: 0, y: 0, z: 0 };
    this.line = null; this.t = 0; this.i = 0; this.b = 0; this.pulse = 0; this.awayT = 0; this.ax = 0; this.ay = 0; this.tilt = 0; this.listen = 0; this.yes = -1;
  }

  say(text, seconds, mood) {
    this.line = score(text, seconds, PACE[mood] ?? 1); this.t = 0; this.i = 0; this.b = 0;
    this.feel(mood, this.line.dur + 1.6);
    this.question = text.trim().endsWith('?'); this.loud = MOODS[mood].loud * (text.includes('!') ? 1.12 : 1);
    this.tilt = (Math.random() - 0.5) * 0.14 + (this.question ? 0.06 * (Math.random() < 0.5 ? -1 : 1) : 0);
    // looking for words: the eyes leave the partner for the first moment
    this.awayT = Math.random() < 0.75 - 0.5 * MOODS[mood].look ? 0.5 + Math.random() * 0.7 : 0; this.aside();
    const s = this.body.motion?.speak;
    if (s) {
      const list = mood === 'stern' || mood === 'calm' ? ['talk4', 'talk1', 'talk3'] : mood === 'urgent' || mood === 'humour' || mood === 'menace' ? ['talk2', 'talk3', 'talk1'] : ['talk1', 'talk4', 'talk2'];
      if (s.w < 0.08) { s.clip = list[Math.floor(Math.random() * list.length)]; s.u = Math.random(); }
      s.energy = MOODS[mood].energy; s.on = mood === 'grief' ? 0.14 : text.length > 14 ? 1 : 0.45;                          // grief keeps the hands still
      if (s.w < 0.08) { s.left = Math.random() < 0.35 ? 0.35 : 1; s.right = 1; }
    }
  }
  aside() { this.ax = (Math.random() < 0.5 ? -1 : 1) * (0.16 + Math.random() * 0.24); this.ay = Math.random() < 0.6 ? 0.1 + Math.random() * 0.12 : -0.08; }
  feel(mood, seconds = 3) { this.goal = MOODS[mood] ?? MOODS.calm; this.goalT = seconds; }
  /** Somebody else speaks to this person. */
  hear(mood, seconds) {
    if (this.line) return;
    this.listen = seconds;
    const m = { grief: 'grief', fear: 'worry', urgent: 'worry', humour: 'warm', warm: 'warm', tender: 'worry', awe: 'awe', menace: 'fear' }[mood];
    if (m && !(m === 'grief' && this.goalT > 0)) { this.goal = blend(MOODS.calm, MOODS[m], 0.5); this.goalT = seconds + 0.8; }
    this.yes = Math.random() < 0.55 ? seconds * (0.45 + Math.random() * 0.45) : -1;
  }
  stop() {
    if (!this.line && !this.mouth.on) return;
    this.line = null; this.mouth.on = false; this.mouth.open = this.mouth.wide = this.mouth.round = 0;
    const s = this.body.motion?.speak; if (s) s.on = 0;
    this.goalT = Math.min(this.goalT, 1.6);
  }

  update(dt, out) {
    if (out) { this.stop(); return; }
    const { mouth, mood, goal, nod, away } = this;
    if ((this.goalT -= dt) <= 0 && this.goal !== MOODS.calm) this.goal = MOODS.calm;
    for (const k in mood) mood[k] = damp(mood[k], goal[k], 3.4, dt);
    let nx = 0, brow = 0;
    this.pulse = damp(this.pulse, 0, 7, dt);
    if (this.line) {
      const { keys, beats, dur } = this.line, t = this.t += dt;
      while (this.i < keys.length - 2 && keys[this.i + 1].t <= t) this.i++;
      const a = keys[this.i], b = keys[this.i + 1], f = smooth(0, 1, (t - a.t) / Math.max(1e-3, b.t - a.t));
      // lips meet for m, b, p even when a frame would jump over it
      const shut = (a.shut && t - a.t < 0.026) || (b.shut && b.t - t < 0.02);
      const L = this.loud;
      mouth.on = true;
      mouth.open = shut ? 0 : (a.open + (b.open - a.open) * f) * L;
      mouth.wide = a.wide + (b.wide - a.wide) * f; mouth.round = a.round + (b.round - a.round) * f;
      while (this.b < beats.length && beats[this.b].t <= t) { this.pulse = beats[this.b].s; this.b++; if (this.awayT <= 0 && Math.random() < 0.1 * (1.6 - goal.look)) { this.awayT = 0.35 + Math.random() * 0.6; this.aside(); } }
      nx = this.pulse * 0.055 * (0.5 + goal.energy); brow = this.pulse * 0.16;
      if (this.question && t > dur * 0.6) { brow += 0.3; nx -= 0.05; }
      if (t >= dur) this.stop();
    } else if (this.listen > 0) {
      this.listen -= dt;
      if (this.yes > 0 && (this.yes -= dt) < 0.7) nx = Math.sin((0.7 - Math.max(0, this.yes)) / 0.7 * Math.PI * 3) * 0.05 * (this.yes > 0 ? 1 : 0);          // a small nod
    }
    if (this.awayT > 0) this.awayT -= dt;
    const ax = this.awayT > 0 ? this.ax : 0, ay = this.awayT > 0 ? this.ay : goal === MOODS.grief ? 0.28 : 0;
    away.x = damp(away.x, ax, 9, dt); away.y = damp(away.y, ay, 7, dt);
    nod.x = damp(nod.x, nx, 13, dt); nod.y = damp(nod.y, this.line ? this.tilt * 0.4 : 0, 4, dt); nod.z = damp(nod.z, this.line ? this.tilt : 0, 4, dt);
    this.brow = damp(this.brow, brow, 11, dt);
  }
}
const blend = (a, b, w) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] + (b[k] - a[k]) * w]));

const bodyOf = (actor) => actor?.visual?.real ?? actor?.real ?? null;
const voiceOf = (actor) => { const b = bodyOf(actor); return b ? (b.voice ??= new Voice(b)) : null; };

/**
 * Let somebody say something. @param {object} actor player, halfling, npc, boss @param {string} text the line as it is shown
 * @param {number} [seconds] time there is; the mouth keeps an easy pace and stops earlier when the line is short
 * @param {{mood?:string, to?:object, who?:string}} [o] `to`: actor that is spoken to
 * @returns {{stop:() => void, seconds:number}|null} null when he has no body to move (yet)
 */
export function speak(actor, text, seconds = 0, o = {}) {
  const v = voiceOf(actor);
  if (!v || !text) return null;
  const mood = MOODS[o.mood] ? o.mood : moodOf(null, o.who, text);
  v.say(text, seconds, mood);
  const line = v.line, time = line.dur;
  audience(actor, o.to, mood, time);
  return { seconds: time, stop() { if (v.line === line) v.stop(); } };
}
export function hush(actor) { bodyOf(actor)?.voice?.stop(); }
export function setMood(actor, mood, seconds = 4) { voiceOf(actor)?.feel(mood, seconds); }

/** Everybody near turns head and eyes to who speaks; the speaker looks at whom he means. */
function audience(speaker, to, mood, seconds) {
  const people = [G.player, G.halfling, ...(G.npcs ?? [])], p = speaker.pos ?? speaker.group?.position;
  let near = to ?? null, best = 9;
  for (const a of people) {
    if (!a || a === speaker || !a.pos || a.removed) continue;
    const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z), body = bodyOf(a);
    if (d > 10) continue;
    if (body?.motion) { body.motion.partner = speaker; body.motion.partnerT = seconds + 2.2; voiceOf(a).hear(mood, seconds); }
    if (!to) { const score = d - (a === last ? 3 : 0) - (a === G.player ? 1 : 0); if (score < best) { best = score; near = a; } }
  }
  const m = bodyOf(speaker)?.motion;
  if (m) { m.partner = near; m.partnerT = seconds + 1.2; }
  last = speaker;
}
let last = null;

// ── hooked to the game ──────────────────────────────────────────────────────────────────────────────────────────────

export function actorOf(who) {
  if (!who || who === 'narrator') return null;
  if (who === 'hero') return G.player;
  if (who === 'milo') return G.halfling;
  return G.npcs?.find((a) => a.npcId === who || a.id === who) ?? G.script?.npc?.(who) ?? G.enemies?.find((e) => e.alive && e.typeId === who) ?? null;
}

/** Every line that is shown moves a mouth: box, bark, cutscene; and hands do what the chapter tells. @returns {{remove:() => void}} */
let installed = null;
export function installActing() {
  if (installed) return installed;
  const { ui, events } = G, off = [], queue = [];
  let list = null, boxed = null;
  const wordsOf = (line) => { const raw = typeof line === 'string' ? line : line?.text; return typeof raw === 'string' ? raw : resolveText(raw, G.profile?.classId ?? G.player?.classId, G.script?.heroName); };
  const start = (line, seconds, to) => {
    const who = typeof line === 'string' ? null : line?.who, actor = actorOf(who), text = wordsOf(line);
    if (!actor || !text) return null;
    const h = speak(actor, text, seconds, { mood: moodOf(line, who, text), who, to });
    if (h) deedsOf(actor, text);
    return h;
  };

  const bark = ui.bark, dialogue = ui.dialogue;
  ui.bark = function (line, ...rest) {
    const late = line?.small === true && standing(), done = bark.call(this, line, ...rest);
    // a passing remark that found no room is dropped by the box; it then must not move a mouth
    const text = wordsOf(line), dur = line?.dur ?? clamp(1.4 + (text?.length ?? 0) * 0.055, 2.2, 7.5);
    if (!late) start(line, dur * 0.92);
    return done;
  };
  ui.dialogue = function (lines, opts) {
    const real = (Array.isArray(lines) ? lines : [lines]).filter(Boolean);
    if (real.length) queue.push(real);
    const done = dialogue.call(this, lines, opts);
    return done;
  };
  off.push(() => { ui.bark = bark; ui.dialogue = dialogue; });

  const on = (name, fn) => { const un = events.on(name, fn); off.push(typeof un === 'function' ? un : () => events.off?.(name, fn)); };
  on('dialogue:line', ({ who, index }) => {
    boxed?.stop(); boxed = null;
    if (index === 0 || !list) list = queue.shift() ?? list;
    const line = list?.[index];
    if (!line || (line.who ?? 'narrator') !== who) return;
    let to = null;
    for (let d = 1; d < list.length && !to; d++) for (const k of [index + d, index - d]) { const a = actorOf(list[k]?.who); if (!to && a && a !== actorOf(who)) to = a; }
    boxed = start(line, 0, to);
  });
  on('state:changed', ({ from, to }) => {
    if (from === 'dialogue' && to !== 'paused') { boxed?.stop(); boxed = null; list = null; queue.length = 0; }
    if (from === 'cutscene' && to === 'playing') for (const a of [G.player, G.halfling, ...(G.npcs ?? [])]) hush(a);
    if (from === 'cutscene' && to === 'playing' && bodyOf(G.halfling)?.motion?.deed?.name === 'weep') bodyOf(G.halfling).act(null);
  });

  // deeds
  on('player:interact', ({ object }) => useObject(object));
  const script = G.script, thing = script?.applyThing;
  if (thing) {
    script.applyThing = function (def, path) {
      const milo = bodyOf(G.halfling);
      if (def?.kind !== 'hat' && def?.id !== 'hut' || def.remove || def.socket !== 'head' || def.on !== 'milo' || G.state === 'loading' || !milo?.active) return thing.call(this, def, path);
      let put = false;
      const place = () => { if (!put) { put = true; thing.call(this, def, path); } };                 // the hat follows the hand
      if (!milo.act('hat', { mid: [0.34, place], onEnd: place, onStop: place })) place();
      return undefined;
    };
    off.push(() => { script.applyThing = thing; });
  }
  let left = 0;
  const frame = (dt) => {
    strides(dt);
    let hat = null;                                                                                 // whoever has the hat in the hand holds it where one sees it
    for (const m of G.script?.things?.byId?.values?.() ?? []) if (m.userData?.kind === 'hat') hat = m.parent;
    for (const a of [G.halfling, ...(G.npcs ?? [])]) { const m = bodyOf(a)?.motion; if (m) m.holding = hat && a.rig?.sockets?.handR === hat ? 1 : 0; }
    const now = G.player?._potionLeft ?? 0;
    if (now > left + 0.5) drink(G.player);
    left = now;
    if (piling && G.state !== 'paused' && (G.state !== 'playing' || (pileT -= 1) < 0)) stopPiling();          // nobody talks bent over a log
  };
  everyFrame.add(frame);
  off.push(() => everyFrame.delete(frame));
  on('halfling:channel', ({ task, progress }) => { if (task === 'repair' && progress < 1) pile(); else if (piling) stopPiling(); });
  return (installed = { remove() { installed = null; for (const f of off.splice(0)) f(); } });
}

/** Is there a subtitle on the screen? */
const standing = () => typeof document !== 'undefined' && !!document.querySelector('.gp-bark.is-on');

/** Movements that belong to certain lines of chapter 1. */
function deedsOf(actor, text) {
  const body = bodyOf(actor);
  if (actor === G.halfling && body) {
    if (/^(Das grobe Holz zuerst|Voll nasser)/.test(text)) body.act(null);
  }
}

let raised = null, raisedT = 0, coming = 0, walk = null, soon = null;
/** The hero lays hands on something. */
function useObject(object, known = false) {
  const hero = G.player, body = bodyOf(hero);
  if (!object || !body?.active) return;
  const id = object.id ?? '', type = object.type ?? '';
  if (id === 'dorffeuer') {
    const milo = G.halfling;
    if (!milo?.visual || Math.hypot(milo.pos.x - hero.pos.x, milo.pos.z - hero.pos.z) > 14) return;
    free(hero);
    raised?.end();
    raised = null; coming = 1; walk = null; great()?.wait?.(9);                                                         // Milo comes running first
    return;
  }
  if (type === 'lever' && !known) { soon = { object, n: 2 }; return; }                              // the story throws it a moment after the button: only then it is known which way it falls
  // whoever pressed the button two steps away comes nearer while his hands go up
  const dx = (object.pos?.x ?? object.x) - hero.pos.x, dz = (object.pos?.z ?? object.z) - hero.pos.z, d = Math.hypot(dx, dz) || 1;
  const side = type === 'lever' ? -(Math.sin(object.yaw ?? 0) * dx + Math.cos(object.yaw ?? 0) * dz) * (object.state?.on ? 1 : -1) / d : 0;     // > 0: the lever comes towards him
  const way = type === 'lever' ? d - 0.8 - 0.35 * Math.max(0, side) : type === 'barricade' ? 1.1 : 0;
  if (way > 0.08) walk = { x: dx / d, z: dz / d, left: Math.min(way, 1.3), t: 0.5 };
  const deed = type === 'lever' ? 'lever' : type === 'barricade' ? 'beam' : null;
  if (deed) { free(hero); if (!body.act(deed, { near: true, grip: type === 'lever' ? handle(object) : null, onEnd: () => armed(hero), onStop: () => armed(hero) })) armed(hero); }
}
// ── things in the hand ──────────────────────────────────────────────────────────────────────────────────────────────

const SHOP = {
  log(s) {
    const g = new THREE.CylinderGeometry(0.034, 0.039, 0.4, 9, 3), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const k = 1 + 0.13 * Math.sin(i * 7.3) * Math.sin(i * 2.1); a.setX(i, a.getX(i) * k); a.setZ(i, a.getZ(i) * k); }
    g.computeVertexNormals();
    const bark = new THREE.MeshStandardMaterial({ color: 0x4a3a2b, roughness: 0.95 }), wood = new THREE.MeshStandardMaterial({ color: 0xa98a5f, roughness: 0.85 });
    const m = new THREE.Mesh(g, [bark, wood, wood]);
    m.rotation.set(0, 0, Math.PI / 2 - 0.15); m.rotateY(0.4); m.position.set(0, -0.085, 0.035); m.scale.setScalar(s * 1.25);
    return m;
  },
  flask(s) {
    const g = new THREE.LatheGeometry([[0, 0], [0.02, 0], [0.029, 0.008], [0.031, 0.03], [0.026, 0.05], [0.011, 0.066], [0.0095, 0.088], [0.0125, 0.092], [0.0125, 0.098], [0.008, 0.098]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x7c1a12, roughness: 0.16, metalness: 0, emissive: 0x3a0803, emissiveIntensity: 0.6 }));
    m.position.set(0, -0.085, 0.03); m.scale.setScalar(s * 1.15);
    return m;
  },
};
/** One of each, for building the shaders before anybody holds them; the same two at every start. */
let both = null;
export const handThings = () => { if (!both) { both = new THREE.Group(); for (const k in SHOP) { const m = SHOP[k](1); m.castShadow = m.receiveShadow = true; both.add(m); } } return both; };
/** A thing that lies in somebody's hand; made once per body, shown when it is needed. */
function inHand(body, kind, hand, on) {
  const all = (body.props ??= {}), key = kind + hand;
  if (!all[key]) { if (!on) return; const bone = body.bones[`hand${hand}`]; if (!bone) return; all[key] = SHOP[kind](body.character.height / 1.8); all[key].castShadow = true; bone.add(all[key]); }
  all[key].visible = on;
}

function drink(hero) {
  const body = bodyOf(hero);
  if (!body?.active) return;
  const id = hero.visual.id, swap = id === 'human', hand = swap ? 'L' : 'R', axe = id === 'dwarf';
  const done = () => { inHand(body, 'flask', hand, false); if (axe) armed(hero); };
  if (!body.act('drink', { swap, arms: hand, onEnd: done, onStop: done })) return;
  if (axe) hero.visual.stowWeapon?.('axe', true);
  inHand(body, 'flask', hand, true);
}

let piling = null, pileT = 0;
/** Milo at the wood: bend, take a log, turn, lay it down. */
function pile() {
  const body = bodyOf(G.halfling);
  pileT = 20;                                                 // frames without news from the work until he lets go
  if (!body?.active || piling?.on) return;
  const mine = piling = { body, on: true }, over = () => { mine.on = false; inHand(body, 'log', 'R', false); };
  if (!body.act('pile', { onEnd: over, onStop: over, tick: (d) => inHand(body, 'log', 'R', d.step === 'pick' ? d.u > 0.45 : d.u < 0.5) })) mine.on = false;
}
function stopPiling() { const p = piling; piling = null; if (p?.on) p.body.act(null); }

/** Where the grip of a lever is while it falls over (the arm of pilot/src/worldObjects.js: pivot 0.62 m up, a good metre long). */
function handle(o) {
  const from = o.state?.on ? -0.62 : 0.62, s = o.scale ?? 1, yaw = o.yaw ?? 0;
  return (out, t) => {
    const k = 0.06 * smooth(0, 0.12, t) + 0.94 * smooth(0.1, 0.46, t) ** 1.6, a = from * (1 - 2 * k), z = Math.sin(a) * 0.94 * s;
    return out.set(o.x + Math.sin(yaw) * z, (o.y ?? 0) + (0.62 + Math.cos(a) * 0.94) * s, o.z + Math.cos(yaw) * z);
  };
}
/** The bowl hangs high above them: the glow leaps from the raised lantern up to it, and only then the great fire catches. */
const LEAP = 1.3, _s = new THREE.Vector3(), _top = new THREE.Vector3(); let flight = 0;
const great = () => G.level?.objects?.dorffeuer?.blaze;
function leap(dt) {
  const was = flight; flight += dt;
  const u = flight - LEAP, o = G.level?.objects?.dorffeuer, lamp = G.halfling?.light;
  if (u < 0 || u > 0.85 || !o || !lamp) return;
  if (was < LEAP) G.audio?.playSfx?.('ember_burst', { vol: 0.6 });
  _s.setFromMatrixPosition(lamp.matrixWorld); _top.set(o.x, (o.y ?? 0) + 7.0 * (o.scale ?? 1), o.z);
  const k = Math.min(1, u / 0.8) ** 1.4; _s.lerp(_top, k); _s.y += Math.sin(k * Math.PI) * 0.9;
  G.fx?.burst?.('ember', _s, { count: 9, scale: 0.3 }); G.fx?.burst?.('fire', _s, { count: 8, scale: 0.3, plain: true }); G.fx?.light?.(_s, { color: 0xff8a30, intensity: 9, dist: 9, dur: 0.16 });
}
function strides(dt) {
  if (soon && --soon.n <= 0) { const { object } = soon; soon = null; useObject(object, true); }
  if (raised && G.player && G.halfling && Math.hypot(G.player.pos.x - G.halfling.pos.x, G.player.pos.z - G.halfling.pos.z) > 2.4) raisedT = 0;       // the story has moved on (skipped)
  if (raised && G.state !== 'paused') leap(dt);
  if (raised && G.state !== 'paused' && (raisedT -= dt) <= 0) { raised.end(); raised = null; armed(G.player); }
  if (coming > 0 && G.state !== 'paused') {
    const hero = G.player, milo = G.halfling;
    if (!hero?.visual || !milo?.visual) { coming = 0; return; }
    const x = hero.pos.x + Math.sin(hero.yaw) * 0.6 - milo.pos.x, z = hero.pos.z + Math.cos(hero.yaw) * 0.6 - milo.pos.z, d = Math.hypot(x, z);
    coming -= dt;
    if (d > 0.25 && coming > 0) { const step = Math.min(d, 6 * dt); milo.moveBy(x / d * step, z / d * step); milo.yaw = Math.atan2(x, z); return; }
    coming = 0; raised = liftUp(hero.visual, milo.visual); raisedT = 5.1; flight = 0;
    great()?.wait?.(raised ? LEAP + 0.8 : 0);
    if (!raised) armed(hero);
  }
  if (!walk) return;
  const hero = G.player, a = hero?.act;
  if (!hero || G.state === 'paused' || (walk.t -= dt) < 0 || walk.left <= 0 || a && a.type !== 'interact') { walk = null; return; }
  const step = Math.min(walk.left, 4.2 * dt);
  walk.left -= step; hero.moveBy(walk.x * step, walk.z * step); hero.yaw = Math.atan2(walk.x, walk.z);
}

/** Both hands empty; the weapons come back when play goes on (in a talk the game itself puts them away and takes them out again). */
function free(hero) { for (const n in hero.visual.weapons) hero.visual.stowWeapon?.(n, true); }
function armed(hero) { if (G.state === 'playing' && !hero.sheathed) for (const n in hero.visual.weapons) hero.visual.stowWeapon?.(n, false); }

export const MOOD_NAMES = Object.keys(MOODS);
