// The few words the realistic chapter says for itself: a note (with a question if need be), a small line about something that
// is being loaded, and the black curtain for a change of quality. Plain DOM inside #pilot; looks are in pilot/kapitel1.css.
const make = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };

export function createNotes(root) {
  const button = (cls, fn) => { const b = make('button', cls); b.type = 'button'; b.addEventListener('click', () => { b.blur(); fn(); }); return b; };
  let answer = null, timer = 0;
  const waitText = make('span'), waitBar = make('i'), wait = make('div', 'k1-wait', waitText, waitBar);
  wait.hidden = true; wait.setAttribute('role', 'status');
  const text = make('span'), off = () => note.classList.remove('is-on');
  const again = button('k1-yes', () => { off(); const go = answer; answer = null; go?.(); }), later = button('k1-no', off);
  const ask = make('div', 'k1-ask', later, again), note = make('div', 'k1-note', text, ask), curtain = make('div', 'k1-curtain');
  note.setAttribute('role', 'status');
  root.append(curtain, wait, note);
  for (const type of ['pointerdown', 'touchstart', 'mousedown', 'wheel']) root.addEventListener(type, (e) => { if (e.target !== root) e.stopPropagation(); }, { passive: true });
  return {
    /** A short message; with `yes` (text of a button that runs `go`) it waits for an answer. */
    note(message, yes = '', go = null, no = 'Später') {
      text.textContent = message; again.textContent = yes; later.textContent = no; ask.hidden = !yes; answer = go;
      note.classList.add('is-on'); clearTimeout(timer);
      if (!yes) timer = setTimeout(off, 5200);
    },
    /** "Lädt …" with a bar in a corner; null takes it away. */
    loading(message, share = 0) { wait.hidden = message === null; if (message !== null) { waitText.textContent = `Lädt ${message}`; waitBar.style.transform = `scaleX(${Math.min(1, share).toFixed(3)})`; } },
    /** Black in or out. @returns {Promise<void>} */
    curtain(on) { curtain.classList.toggle('is-on', on); return new Promise((resolve) => { setTimeout(resolve, on ? 230 : 260); }); },
  };
}
