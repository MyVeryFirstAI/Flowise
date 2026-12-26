// One-time note for devices whose page stays upright while the game lies across it (core/stage.js): hold the device
// sideways. It sits outside the stage and stands upright on the page, readable for somebody who holds the device upright,
// covers only the right end of the picture and never blocks the game.
import { stage, onStageChange } from '../core/stage.js';
import { el, icon, button } from './kit.js';

const SHOW_TIME = 15000;      // ms until the note leaves by itself

/**
 * Show the note while the stage is turned. It goes away with its button, after a while, or when the page turns.
 * @param {() => void} onSeen called once, when the note has done its job
 * @returns {() => void} removes the note without calling onSeen
 */
export function showTurnNote(onSeen) {
  const text = el('p', 'gp-turnnote__text', el('b', '', 'Halte dein Gerät quer'), 'Das Spiel liegt im Querformat und füllt so den ganzen Bildschirm.');
  const close = button('', { cls: 'gp-button--icon', icon: 'close', title: 'Hinweis schließen', onClick: () => finish() });
  const note = el('aside', 'gp-turnnote', icon('rotate'), text, close);
  note.setAttribute('role', 'status');
  document.body.append(note);
  const remove = () => { clearTimeout(timer); off(); note.remove(); };
  const finish = () => { remove(); onSeen(); };
  const timer = setTimeout(finish, SHOW_TIME);
  const off = onStageChange(() => { if (!stage.turned) finish(); });
  return remove;
}
