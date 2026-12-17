import { QUIZZES } from './learn-data.js';
import { renderMC, typeset } from './quiz.js';

const KEY = 'u8-learn';
const store = JSON.parse(localStorage.getItem(KEY) || '{}');
const save = () => localStorage.setItem(KEY, JSON.stringify(store));

/* lesson id -> quick-check key */
const QUIZ_OF = { idea: 'idea', avg: 'avg', motion: 'motion', accum: 'accum', 'area-dx': 'areadx', 'area-dy': 'aready',
  cross: 'cross', disk: 'disk', washer: 'washer', arc: 'arc', final: 'final' };

const tocLinks = [...document.querySelectorAll('#toc-nav a')];
const lessons = tocLinks.map(a => document.querySelector(a.getAttribute('href')));

/* ---------- mobile lesson picker (a copy of the sidebar) ---------- */
const picker = document.querySelector('.lesson-picker');
const pickerBtn = picker.querySelector('.picker-btn');
const panel = picker.querySelector('.picker-panel');
panel.appendChild(document.getElementById('toc-nav').cloneNode(true)).removeAttribute('id');
const panelLinks = [...panel.querySelectorAll('a')];
const setPicker = (open) => { panel.classList.toggle('open', open); pickerBtn.setAttribute('aria-expanded', open); };
pickerBtn.addEventListener('click', () => setPicker(!panel.classList.contains('open')));
panel.addEventListener('click', (e) => { if (e.target.closest('a')) setPicker(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setPicker(false); });
document.addEventListener('click', (e) => { if (!picker.contains(e.target)) setPicker(false); });

typeset(document.querySelector('.doc'));
typeset(document.querySelector('.toc'));
typeset(panel);

/* ---------- prev / next at the end of every lesson ---------- */
const titleOf = (a) => a.querySelector('span:not(.n)').innerHTML;
lessons.forEach((sec, i) => {
  if (!sec) return;
  const nav = document.createElement('nav');
  nav.className = 'pager';
  nav.setAttribute('aria-label', 'Lesson navigation');
  const prev = tocLinks[i - 1], next = tocLinks[i + 1];
  if (prev) nav.innerHTML += `<a class="prev" href="${prev.getAttribute('href')}"><span class="dir">Previous</span><span class="ttl">${titleOf(prev)}</span></a>`;
  if (next) nav.innerHTML += `<a class="next" href="${next.getAttribute('href')}"><span class="dir">Next</span><span class="ttl">${titleOf(next)}</span></a>`;
  else nav.innerHTML += `<a class="next" href="practice.html"><span class="dir">Next</span><span class="ttl">Practice questions</span></a>`;
  sec.appendChild(nav);
});

/* ---------- quick checks ---------- */
function renderBox(box) {
  const key = box.dataset.quiz, qs = QUIZZES[key];
  const title = key === 'final' ? 'Final self-test' : 'Check your understanding';
  box.innerHTML = `<div class="check-head"><h3>${title}</h3><span class="count"></span></div>`;
  const count = box.querySelector('.count');
  const update = () => {
    const done = qs.filter((_, i) => store[`${key}.${i}`] != null).length;
    const right = qs.filter((_, i) => store[`${key}.${i}`]?.ok).length;
    count.textContent = done ? `${right} of ${qs.length} correct` : `${qs.length} questions`;
    refreshProgress();
  };
  qs.forEach((q, i) => {
    const wrap = document.createElement('div');
    wrap.className = 'q';
    wrap.innerHTML = `<div class="q-num">Question ${i + 1} of ${qs.length}</div><div class="q-host"></div>`;
    box.appendChild(wrap);
    const prev = store[`${key}.${i}`];
    renderMC(wrap.querySelector('.q-host'), q, {
      name: `${key}-${i}`,
      previous: prev ? prev.pick : null,
      onAnswer: (ok, pick) => { store[`${key}.${i}`] = { ok, pick }; save(); update(); foot.hidden = false; },
    });
  });
  const foot = document.createElement('div');
  foot.className = 'check-foot';
  foot.innerHTML = `<button type="button" class="link-btn danger">Reset these questions</button>`;
  foot.hidden = !qs.some((_, i) => store[`${key}.${i}`] != null);
  foot.querySelector('button').addEventListener('click', () => {
    qs.forEach((q, i) => { delete store[`${key}.${i}`]; delete q.order; });
    save();
    renderBox(box);
  });
  box.appendChild(foot);
  update();
}
document.querySelectorAll('[data-quiz]').forEach(renderBox);

function refreshProgress() {
  let total = 0, ok = 0, bad = 0;
  for (const [key, qs] of Object.entries(QUIZZES)) qs.forEach((_, i) => {
    total++; const r = store[`${key}.${i}`]; if (r) r.ok ? ok++ : bad++;
  });
  document.getElementById('toc-count').textContent = `${ok + bad} / ${total}`;
  const bar = document.getElementById('toc-bar');
  bar.querySelector('.ok').style.width = (ok / total * 100) + '%';
  bar.querySelector('.bad').style.width = (bad / total * 100) + '%';
  bar.title = `${ok} correct, ${bad} incorrect`;
  // a lesson is done once every question in its quick check is answered
  [tocLinks, panelLinks].forEach(list => list.forEach(a => {
    const key = QUIZ_OF[a.getAttribute('href').slice(1)];
    const done = key && QUIZZES[key].every((_, i) => store[`${key}.${i}`] != null);
    a.classList.toggle('done', !!done);
  }));
}
refreshProgress();

/* ---------- figures (mount lazily) ---------- */
const mounts = {
  slices: el => import('./viz3d.js').then(m => m.sliceStack(el)),
  cross: el => import('./viz3d.js').then(m => m.crossSections(el)),
  revolve: el => import('./viz3d.js').then(m => m.revolve(el)),
  avg: el => import('./viz2d.js').then(m => m.avgValue(el)),
  particle: el => import('./viz2d.js').then(m => m.particle(el)),
  tank: el => import('./viz2d.js').then(m => m.tank(el)),
  areaslices: el => import('./viz2d.js').then(m => m.areaSlices(el)),
  arc: el => import('./viz2d.js').then(m => m.arcLength(el)),
};
const io = new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    mounts[e.target.dataset.viz](e.target).catch(err => console.error(err));
  });
}, { rootMargin: '600px 0px' });
document.querySelectorAll('[data-viz]').forEach(el => io.observe(el));

/* ---------- current lesson ---------- */
const readBar = picker.querySelector('.read');
let current = -1;
function onScroll() {
  const y = window.scrollY + innerHeight * 0.3;
  let cur = 0;
  lessons.forEach((s, i) => { if (s && s.offsetTop <= y) cur = i; });
  if (cur !== current) {
    current = cur;
    [tocLinks, panelLinks].forEach(list => list.forEach((a, i) => {
      a.classList.toggle('active', i === cur);
      if (i === cur) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    }));
    const a = tocLinks[cur];
    pickerBtn.querySelector('.n').textContent = a.querySelector('.n').textContent || '•';
    pickerBtn.querySelector('.t').innerHTML = titleOf(a);
    // keep the active item visible in a long sidebar
    const toc = document.querySelector('.toc');
    const r = a.getBoundingClientRect(), tr = toc.getBoundingClientRect();
    if (r.top < tr.top + 80 || r.bottom > tr.bottom - 20) toc.scrollTop += r.top - tr.top - tr.height / 3;
  }
  const h = document.documentElement.scrollHeight - innerHeight;
  readBar.style.width = (h > 0 ? scrollY / h * 100 : 0) + '%';
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll, { passive: true });
onScroll();
