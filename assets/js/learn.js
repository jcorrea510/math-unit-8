import { QUIZZES } from './learn-data.js';
import { renderMC, typeset } from './quiz.js';

typeset(document.querySelector('.doc'));

/* ---------- inline quizzes ---------- */
const store = JSON.parse(localStorage.getItem('u8-learn') || '{}');
document.querySelectorAll('[data-quiz]').forEach(box => {
  const key = box.dataset.quiz, qs = QUIZZES[key];
  const title = key === 'final' ? 'Eight questions, all topics' : 'Check yourself';
  box.innerHTML = `<div class="check-head"><h3>${title}</h3><span class="count"></span></div>`;
  const count = box.querySelector('.count');
  const update = () => {
    const done = qs.filter((_, i) => store[`${key}.${i}`] != null).length;
    const right = qs.filter((_, i) => store[`${key}.${i}`]?.ok).length;
    count.textContent = done ? `${right} / ${qs.length} right` : `${qs.length} questions`;
  };
  qs.forEach((q, i) => {
    const host = document.createElement('div');
    host.className = 'q';
    box.appendChild(host);
    const prev = store[`${key}.${i}`];
    renderMC(host, q, {
      previous: prev ? prev.pick : null,
      onAnswer: (ok, pick) => { store[`${key}.${i}`] = { ok, pick }; localStorage.setItem('u8-learn', JSON.stringify(store)); update(); },
    });
  });
  if (key === 'final' || Object.keys(store).some(k => k.startsWith(key + '.'))) {
    const reset = document.createElement('button');
    reset.className = 'btn ghost small'; reset.type = 'button'; reset.textContent = 'Reset these questions';
    reset.style.marginTop = '1rem';
    reset.addEventListener('click', () => {
      qs.forEach((q, i) => { delete store[`${key}.${i}`]; delete q.order; });
      localStorage.setItem('u8-learn', JSON.stringify(store));
      box.querySelectorAll('.q').forEach((host, i) => renderMC(host, qs[i], { onAnswer: (ok, pick) => { store[`${key}.${i}`] = { ok, pick }; localStorage.setItem('u8-learn', JSON.stringify(store)); update(); } }));
      update();
    });
    box.appendChild(reset);
  }
  update();
});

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

/* ---------- side nav + reading bar ---------- */
const links = [...document.querySelectorAll('.sidenav a')];
const sections = links.map(a => document.querySelector(a.getAttribute('href')));
const bar = document.getElementById('readbar');
const topbar = document.querySelector('.topbar');
function onScroll() {
  const y = window.scrollY + 140;
  let cur = 0;
  sections.forEach((s, i) => { if (s && s.offsetTop <= y) cur = i; });
  links.forEach((a, i) => a.classList.toggle('active', i === cur));
  const h = document.documentElement.scrollHeight - innerHeight;
  bar.style.width = (h > 0 ? scrollY / h * 100 : 0) + '%';
  topbar.classList.toggle('scrolled', scrollY > 8);
}
addEventListener('scroll', onScroll, { passive: true });
onScroll();
