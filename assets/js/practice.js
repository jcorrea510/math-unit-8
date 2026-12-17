import { QUESTIONS, TOPICS } from './questions.js';
import { renderMC, renderFRQ } from './quiz.js';

const KEY = 'u8-bank';
const store = JSON.parse(localStorage.getItem(KEY) || '{}');
const save = () => localStorage.setItem(KEY, JSON.stringify(store));

const state = { topic: 'all', calc: 'all', show: 'all', idx: 0 };
const params = new URLSearchParams(location.search);
if (params.get('topic') && TOPICS[params.get('topic')]) state.topic = params.get('topic');

/* ---------- filters ---------- */
const topicRow = document.getElementById('f-topic');
const chip = (v, label) => `<button class="chip${state.topic === v ? ' on' : ''}" data-v="${v}" type="button">${label}</button>`;
topicRow.insertAdjacentHTML('beforeend', chip('all', 'All') + Object.entries(TOPICS).map(([k, l]) => chip(k, l)).join(''));

function bindRow(id, key) {
  const row = document.getElementById(id);
  row.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    row.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b));
    state[key] = b.dataset.v; state.idx = 0; render();
  });
}
bindRow('f-topic', 'topic'); bindRow('f-calc', 'calc'); bindRow('f-show', 'show');

function list() {
  return QUESTIONS.filter(q =>
    (state.topic === 'all' || q.topic === state.topic) &&
    (state.calc === 'all' || (state.calc === 'yes') === q.calc) &&
    (state.show === 'all' || (state.show === 'new' ? !store[q.id] : store[q.id] && !store[q.id].ok)));
}

/* ---------- stats ---------- */
function stats() {
  const done = QUESTIONS.filter(q => store[q.id]).length;
  const right = QUESTIONS.filter(q => store[q.id]?.ok).length;
  document.getElementById('s-done').textContent = done;
  document.getElementById('s-right').textContent = right;
  document.getElementById('s-acc').textContent = done ? Math.round(right / done * 100) + '%' : '–';
  document.getElementById('s-total').textContent = QUESTIONS.length;
}

/* ---------- card ---------- */
const card = document.getElementById('card');
const dots = document.getElementById('dots');

function render() {
  const qs = list();
  stats();
  if (!qs.length) {
    card.innerHTML = `<div class="empty"><p>No questions match these filters.</p><p class="muted">${state.show === 'missed' ? 'Nothing missed here. Nice.' : 'Try a different combination.'}</p></div>`;
    dots.innerHTML = '';
    return;
  }
  state.idx = Math.max(0, Math.min(state.idx, qs.length - 1));
  const q = qs[state.idx];
  card.innerHTML = `
    <div class="qmeta">
      <span class="pill">${TOPICS[q.topic]}</span>
      <span class="pill ${q.calc ? 'calc' : 'nocalc'}">${q.calc ? 'Calculator' : 'No calculator'}</span>
      ${q.type === 'frq' ? '<span class="pill frq">Free response</span>' : ''}
      <span class="qnum">${state.idx + 1} / ${qs.length}</span>
    </div>
    <div class="qbody"></div>
    <div class="qnav">
      <button class="btn ghost small" data-go="-1" type="button" ${state.idx === 0 ? 'disabled' : ''}>← Previous</button>
      <div class="right">
        <button class="btn ghost small" data-go="rand" type="button">Random</button>
        <button class="btn small" data-go="1" type="button" ${state.idx === qs.length - 1 ? 'disabled' : ''}>Next <span class="arrow">→</span></button>
      </div>
    </div>`;
  const body = card.querySelector('.qbody');
  const prev = store[q.id];
  const onAnswer = (ok, pick) => { store[q.id] = { ok, pick }; save(); stats(); drawDots(qs); };
  if (q.type === 'frq') renderFRQ(body, q, { onAnswer, previous: prev ? prev.ok : null });
  else renderMC(body, q, { onAnswer, previous: prev ? prev.pick : null });

  card.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
    const g = b.dataset.go;
    if (g === 'rand') {
      const pool = qs.map((x, i) => i).filter(i => i !== state.idx && !store[qs[i].id]);
      const from = pool.length ? pool : qs.map((x, i) => i).filter(i => i !== state.idx);
      if (from.length) state.idx = from[Math.floor(Math.random() * from.length)];
    } else state.idx += +g;
    render();
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  drawDots(qs);
}

function drawDots(qs) {
  dots.innerHTML = '';
  qs.forEach((q, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = `${i + 1}. ${TOPICS[q.topic]}`;
    b.setAttribute('aria-label', `Question ${i + 1}`);
    if (store[q.id]) b.classList.add(store[q.id].ok ? 'right' : 'wrong');
    if (i === state.idx) b.classList.add('cur');
    b.addEventListener('click', () => { state.idx = i; render(); });
    dots.appendChild(b);
  });
}

document.getElementById('reset').addEventListener('click', () => {
  if (!confirm('Clear all your saved answers?')) return;
  Object.keys(store).forEach(k => delete store[k]); save();
  QUESTIONS.forEach(q => delete q.order);
  render();
});

addEventListener('keydown', e => {
  if (e.target.closest('input, textarea')) return;
  if (e.key === 'ArrowRight') card.querySelector('[data-go="1"]:not(:disabled)')?.click();
  if (e.key === 'ArrowLeft') card.querySelector('[data-go="-1"]:not(:disabled)')?.click();
});
const topbar = document.querySelector('.topbar');
addEventListener('scroll', () => topbar.classList.toggle('scrolled', scrollY > 8), { passive: true });

render();
