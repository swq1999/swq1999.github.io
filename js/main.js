import { T, readTheme, onTheme } from './iso.js';
import { startDevice } from './device.js';
import { startLab } from './lab.js';
import { startHand, startSquat, startArt } from './figures.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement;
readTheme();

/* ---- demos ---- */
const device = startDevice($('#device'), {
  handle: $('#handle'), toggle: $('#apart'), logo: $('.home path').getAttribute('d'),
  readout: s => { const t = `turn ${Math.round(-s.yaw * 180 / Math.PI)}°  tilt ${Math.round(s.pitch * 180 / Math.PI)}°`; const r = $('#readout'); if (r.textContent !== t) r.textContent = t; },
});
startLab($('#rig'));
startHand($('#hand'), $('#hand-msg'), ['contact', 'lift', 'reps', 'work', 'experience', 'about'].map(id => ({ id, name: $(`.bar a[href="#${id}"]`).textContent })));
startSquat($('#gym')); startArt();
document.fonts?.ready.then(() => onTheme.forEach(f => f()));

/* ---- where you are ---- */
const parts = $$('main > section'), links = new Map($$('.bar nav a').map(a => [a.hash.slice(1), a]));
let tops = [], current = null, queued = false, last = 0, end = 0;
const place = () => {
  queued = false; document.body.classList.toggle('moved', scrollY > 6);
  const now = Math.max(0, Math.min(scrollY, end - innerHeight)), moved = now - last;            // clamped, so a bounce at either end doesn't count
  if (now < 80) document.body.classList.remove('tucked'); else if (Math.abs(moved) > 6) document.body.classList.toggle('tucked', moved > 0);
  if (Math.abs(moved) > 6) last = now;                                                          // phones hide the bar on the way down
  const y = scrollY + innerHeight * 0.45; let i = 0; while (i < tops.length - 1 && tops[i + 1] <= y) i++;
  if (parts[i].id === current) return;
  links.get(current)?.removeAttribute('aria-current'); current = parts[i].id; links.get(current)?.setAttribute('aria-current', 'true');
  parts[i].classList.add('live'); document.body.classList.toggle('at-top', i === 0);        // the signal runs down that wire once
};
const measure = () => { tops = parts.map(p => p.offsetTop); end = root.scrollHeight; place(); };
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(place); } }, { passive: true });
new ResizeObserver(measure).observe(document.body); addEventListener('resize', measure);
$$('.bar nav a').forEach((a, i) => { a.onpointerenter = () => device.light(6 - i); a.onpointerleave = () => device.light(-1); });

/* ---- experience on a phone: every job on one shared timeline that stays in view ---- */
const jobs = $('.jobs'), lanes = document.createElement('div'); lanes.className = 'lanes';
$$('article', jobs).forEach(job => {
  const lane = document.createElement('b'), bar = $('.span i', job).cloneNode(); lane.append(bar); lanes.append(lane);
  lane.onclick = () => job.scrollIntoView();
  new IntersectionObserver(([e]) => lane.classList.toggle('on', e.isIntersecting), { rootMargin: '-45% 0px -54.9% 0px' }).observe(job);
});
$('.years', jobs).append(lanes); jobs.classList.add('shared');

/* ---- light and dark ---- */
function flip() {
  const to = root.dataset.theme === 'light' ? 'dark' : 'light'; root.dataset.theme = to;
  try { localStorage.theme = to; } catch { /* private mode */ }
  $('meta[name=theme-color]').content = to === 'light' ? '#d9dddf' : '#121416'; readTheme(); onTheme.forEach(f => f());
}
$('#theme').onclick = flip;

/* ---- hangman, on the side ---- */
const play = () => import('./hangman.js').then(m => m.play($('#hangman')));
addEventListener('click', e => { if (e.target.closest('[data-play]')) { palette.close(); play(); } });

/* ---- the quick menu: press / ---- */
const palette = $('#palette'), find = $('#find'), list = $('#found');
const mail = 'quadrisyedw@gmail.com';
const items = [
  ...$$('.bar nav a').map((a, i) => ({ text: a.textContent, wire: 6 - i, run: () => { location.hash = a.hash; } })),
  { text: 'Play hangman', run: play },
  { text: 'Switch between light and dark', run: flip }, { text: 'Download my CV', run: () => $('.hero a[download], .hero a[href$=".pdf"]').click() },
  { text: 'Copy my email address', run: () => navigator.clipboard?.writeText(mail).catch(() => { location.href = 'mailto:' + mail; }) },
];
let at = 0;
function filter() {
  const q = find.value.trim().toLowerCase(), hit = items.filter(i => i.text.toLowerCase().includes(q)); at = 0;
  list.replaceChildren(...hit.map((it, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = it.text; if (it.wire !== undefined) b.style.setProperty('--c', `var(--w${it.wire})`);
    b.className = i === 0 && q ? 'at' : ''; b.onclick = () => { palette.close(); it.run(); }; return b;
  }));
  if (!hit.length) list.textContent = 'Nothing by that name.';
}
function openPalette() { find.value = ''; filter(); palette.showModal(); if (matchMedia('(hover:hover)').matches) find.focus(); else palette.focus(); }
find.oninput = filter;
palette.addEventListener('keydown', e => {
  const all = $$('button', list); if (!all.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[at].className = ''; at = (at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length; all[at].className = 'at'; all[at].scrollIntoView({ block: 'nearest' }); }
  if (e.key === 'Enter' && e.target === find) { e.preventDefault(); all[at].click(); }
});
$$('[data-menu]').forEach(b => { b.onclick = openPalette; });
addEventListener('keydown', e => { if (e.key === '/' && !e.target.closest('input,textarea,dialog')) { e.preventDefault(); openPalette(); } });
$$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('.shut')) d.close(); }));

/* ---- certificates ---- */
for (const b of $$('[data-cert]')) b.onclick = () => { const i = $('#cert img'); i.src = b.dataset.cert; i.alt = b.dataset.alt; $('#cert').showModal(); };

/* ---- contact form ---- */
const form = $('#contact-form'), status = $('#c-status');
form.addEventListener('submit', async e => {
  e.preventDefault(); const btn = $('button', form); btn.disabled = true; status.textContent = 'Sending…';
  try {
    const r = await (await fetch(form.action, { method: 'POST', body: new FormData(form) })).json();
    if (r.result !== 'success') throw new Error(r.error || 'not saved');
    form.reset(); status.textContent = 'Sent. Thank you, I’ll reply by email.';
  } catch { status.textContent = `That didn’t send. Please email ${mail} instead.`; }
  btn.disabled = false;
});
$('#year').textContent = new Date().getFullYear();
