// One of my first programs, moved from the terminal to the browser. Same rules as the original.
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const WORDS = 'SENSOR LIFT CAMERA ROBOT SIGNAL PYTHON WIRE BRIDGE PLANET COPPER ENGINE WINDOW GARDEN MARKET PENCIL SILVER TUNNEL VOYAGE WINTER YELLOW ANCHOR BASKET CIRCLE DESERT FOREST GUITAR HARBOUR ISLAND JACKET KITCHEN LANTERN MAGNET NEEDLE ORCHARD PEPPER RIVER SHADOW TEMPLE VALLEY WHISPER BALANCE COMPASS DIAMOND FEATHER HORIZON JOURNEY LIBRARY MACHINE NETWORK PATTERN QUARTER RAINBOW SCIENCE THUNDER VILLAGE WEATHER BUTTON CARPET DINNER ENERGY FLOWER GRAVITY HAMMER INSECT KETTLE LADDER MIRROR OXYGEN PAPER ROCKET SADDLE TICKET VIOLIN WALLET ZIPPER BATTERY CONCRETE DISTANCE ELEVATOR KEYBOARD MOUNTAIN NOTEBOOK PRESSURE TRIANGLE UMBRELLA'.split(' ');
const pick = a => a[Math.floor(Math.random() * a.length)];

function hangman(box) {
  let word, lives, all, got, over;
  const wires = el('div', { className: 'lives' }), slots = el('p', { className: 'slots' }), note = el('p', { className: 'note' }), pad = el('div', { className: 'letters' }), again = el('button', { className: 'btn', type: 'button', textContent: 'New word' });
  note.setAttribute('role', 'status');
  const keys = Object.fromEntries([...'QWERTYUIOPASDFGHJKLZXCVBNM'].map(l => { const b = el('button', { type: 'button', textContent: l }); b.onclick = () => guess(l); pad.append(b); return [l, b]; }));
  function paint() {
    slots.replaceChildren(...[...word].map(l => el('span', { textContent: got.has(l) || over ? l : '', className: over && !got.has(l) ? 'missed' : '' })));
    slots.setAttribute('aria-label', [...word].map(l => (got.has(l) || over ? l : 'blank')).join(' '));
    wires.replaceChildren(...Array.from({ length: all }, (_, i) => el('i', { className: i < lives ? '' : 'cut' }))); wires.setAttribute('aria-label', `${lives} of ${all} lives left`);
  }
  function start() {
    word = pick(WORDS); all = lives = word.length + 2; got = new Set(); over = false;
    for (const b of Object.values(keys)) { b.disabled = false; b.className = ''; }
    note.textContent = `${word.length} letters, ${lives} lives. Every miss cuts a wire.`; paint();
  }
  function guess(l) {
    if (over || keys[l].disabled) return;
    keys[l].disabled = true;
    if (word.includes(l)) { got.add(l); keys[l].className = 'hit'; } else { lives--; keys[l].className = 'miss'; }
    if ([...word].every(x => got.has(x))) { over = true; note.textContent = `You’ve won! The word was ${word}.`; }
    else if (!lives) { over = true; note.textContent = `Game over. The word was ${word}.`; }
    else note.textContent = `${lives} ${lives === 1 ? 'life' : 'lives'} left.`;
    paint(); if (over) { for (const b of Object.values(keys)) b.disabled = true; again.focus(); }
  }
  wires.setAttribute('role', 'img'); again.onclick = start; box.append(wires, slots, note, pad, again); start();
  return e => { const l = e.key.toUpperCase(); if (keys[l] && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); guess(l); } };
}

let onKey = null;
export function play(dialog) {
  const box = dialog.querySelector('.game'); box.replaceChildren();
  if (!dialog.open) { dialog.showModal(); dialog.focus(); }
  dialog.removeEventListener('keydown', onKey); onKey = hangman(box); dialog.addEventListener('keydown', onKey);
}
