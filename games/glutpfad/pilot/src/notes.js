// The few words the realistic chapter says for itself: a note (with a question if need be), a small line about something that
// is being loaded, and the black curtain for a change of quality. Plain DOM inside #pilot; looks are in pilot/kapitel1.css.
// A plain note comes at once and goes by itself. A question waits for a calm moment (`calm()` true: no fight, no talk, no scene, no menu,
// no subtitle), steps aside as soon as that is over, and goes by itself after some seconds: nobody has to answer it.
const make = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const PLAIN = 5.2, ASKED = 8, STEP = 0.2;             // seconds a note, a question stays in sight; between two looks around

export function createNotes(root, { calm = () => true } = {}) {
  const button = (cls, fn) => { const b = make('button', cls); b.type = 'button'; b.addEventListener('click', () => { b.blur(); fn(); }); return b; };
  let now = null, timer = 0;                           // {go, asks, left}
  const waitText = make('span'), waitBar = make('i'), wait = make('div', 'k1-wait', waitText, waitBar);
  wait.hidden = true; wait.setAttribute('role', 'status');
  const text = make('span'), off = () => { now = null; clearInterval(timer); timer = 0; note.classList.remove('is-on'); };
  const again = button('k1-yes', () => { const go = now?.go; off(); go?.(); }), later = button('k1-no', off);
  const ask = make('div', 'k1-ask', later, again), note = make('div', 'k1-note', text, ask), curtain = make('div', 'k1-curtain');
  note.setAttribute('role', 'status');
  root.append(curtain, wait, note);
  for (const type of ['pointerdown', 'touchstart', 'mousedown', 'wheel']) root.addEventListener(type, (e) => { if (e.target !== root) e.stopPropagation(); }, { passive: true });
  function look() {
    if (!now) return;
    const on = !now.asks || calm();
    note.classList.toggle('is-on', on);
    if (on && (now.left -= STEP) <= 0) off();
  }
  return {
    /** A short message; with `yes` (text of a button that runs `go`) it is a question. */
    note(message, yes = '', go = null, no = 'Später') {
      text.textContent = message; again.textContent = yes; later.textContent = no; ask.hidden = !yes; note.classList.toggle('is-asking', !!yes);
      now = { go, asks: !!yes, left: yes ? ASKED : PLAIN };
      if (!timer) timer = setInterval(look, STEP * 1000);
      look();
    },
    /** A question that is still waiting for its moment, or in sight. */
    get waiting() { return !!now; },
    /** "Lädt …" with a bar in a corner; null takes it away. */
    loading(message, share = 0) { wait.hidden = message === null; if (message !== null) { waitText.textContent = `Lädt ${message}`; waitBar.style.transform = `scaleX(${Math.min(1, share).toFixed(3)})`; } },
    /** Black in or out. @returns {Promise<void>} */
    curtain(on) { curtain.classList.toggle('is-on', on); return new Promise((resolve) => { setTimeout(resolve, on ? 230 : 260); }); },
  };
}
