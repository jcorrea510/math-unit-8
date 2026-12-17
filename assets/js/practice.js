import { QUESTIONS, TOPICS } from './questions.js';
import { renderMC, renderFRQ, LETTERS } from './quiz.js';

const KEY = 'u8-bank';
const store = JSON.parse(localStorage.getItem(KEY) || '{}');
const save = () => localStorage.setItem(KEY, JSON.stringify(store));

const state = { topic: 'all', calc: 'all', show: 'all', idx: 0 };
const params = new URLSearchParams(location.search);
if (params.get('topic') && TOPICS[params.get('topic')]) state.topic = params.get('topic');

const $ = (id) => document.getElementById(id);
const ARROW_L = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg>';
const ARROW_R = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"/></svg>';
const SHUFFLE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4.5h2.5c2.5 0 4.5 7 7 7H14M2 11.5h2.5c1 0 1.9-1 2.7-2.3M9 6.6c.7-1.2 1.5-2.1 2.5-2.1H14M12.2 2.8L14 4.5l-1.8 1.7M12.2 9.8l1.8 1.7-1.8 1.7"/></svg>';

/* ---------- filters ---------- */
const topicList = $('f-topic');
const topicKeys = ['all', ...Object.keys(TOPICS)];
topicList.innerHTML = topicKeys.map(k =>
  `<li><button type="button" data-v="${k}" aria-pressed="${state.topic === k}"><span>${k === 'all' ? 'All topics' : TOPICS[k]}</span><span class="cnt"></span></button></li>`).join('');
topicList.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  state.topic = b.dataset.v; state.idx = 0;
  topicList.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  render(true);
});
function bindSeg(id, key) {
  const row = $(id);
  row.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    row.querySelectorAll('button').forEach(c => { c.classList.toggle('on', c === b); c.setAttribute('aria-pressed', c === b); });
    state[key] = b.dataset.v; state.idx = 0; render(true);
  });
}
bindSeg('f-calc', 'calc'); bindSeg('f-show', 'show');

const toggle = document.querySelector('.filters-toggle'), fbody = $('filters-body');
toggle.addEventListener('click', () => {
  const open = !fbody.classList.contains('open');
  fbody.classList.toggle('open', open); toggle.setAttribute('aria-expanded', open);
});

function list() {
  return QUESTIONS.filter(q =>
    (state.topic === 'all' || q.topic === state.topic) &&
    (state.calc === 'all' || (state.calc === 'yes') === q.calc) &&
    (state.show === 'all' || (state.show === 'new' ? !store[q.id] : store[q.id] && !store[q.id].ok)));
}

/* ---------- progress ---------- */
function stats() {
  const done = QUESTIONS.filter(q => store[q.id]).length;
  const right = QUESTIONS.filter(q => store[q.id]?.ok).length;
  $('s-done').textContent = done;
  $('s-total').textContent = QUESTIONS.length;
  $('s-right').textContent = right;
  $('s-wrong').textContent = done - right;
  $('s-bar').querySelector('.ok').style.width = (right / QUESTIONS.length * 100) + '%';
  $('s-bar').querySelector('.bad').style.width = ((done - right) / QUESTIONS.length * 100) + '%';
  topicList.querySelectorAll('button').forEach(b => {
    const k = b.dataset.v;
    const qs = QUESTIONS.filter(q => k === 'all' || q.topic === k);
    b.querySelector('.cnt').textContent = `${qs.filter(q => store[q.id]).length}/${qs.length}`;
  });
  const calcL = { all: 'Any calculator', no: 'No calculator', yes: 'Calculator' }[state.calc];
  const showL = { all: '', new: ' · Unanswered', missed: ' · Incorrect' }[state.show];
  $('f-sum').textContent = `${state.topic === 'all' ? 'All topics' : TOPICS[state.topic]} · ${calcL}${showL}`;
}

/* ---------- question panel ---------- */
const card = $('card');
const dots = $('dots');
let ctl = null;

function statusTag(q) {
  const r = store[q.id];
  if (!r) return '';
  return r.ok ? '<span class="tag tag-ok">Correct</span>' : '<span class="tag tag-bad">Incorrect</span>';
}

function render(fromFilter = false) {
  const qs = list();
  stats();
  if (!qs.length) {
    ctl = null;
    card.innerHTML = `<div class="empty"><h3>No questions match these filters</h3><p>${state.show === 'missed' ? 'You have no incorrect answers in this set.' : state.show === 'new' ? 'You have answered every question in this set.' : 'Try a different combination.'}</p></div>`;
    dots.innerHTML = '';
    return;
  }
  state.idx = Math.max(0, Math.min(state.idx, qs.length - 1));
  const q = qs[state.idx];
  const first = state.idx === 0, last = state.idx === qs.length - 1;
  card.innerHTML = `
    <div class="qbar">
      <span class="pos">Question ${state.idx + 1} <span class="muted">of ${qs.length}</span></span>
      <span class="tag">${TOPICS[q.topic]}</span>
      <span class="tag ${q.calc ? 'tag-calc' : 'tag-nocalc'}">${q.calc ? 'Calculator' : 'No calculator'}</span>
      ${q.type === 'frq' ? '<span class="tag tag-frq">Free response</span>' : ''}
      <span class="q-status">${statusTag(q)}</span>
      <div class="nav">
        <button class="btn btn-quiet btn-sm" data-go="rand" type="button" title="Random unanswered question">${SHUFFLE}<span class="lbl">Random</span></button>
        <button class="btn btn-quiet btn-sm btn-icon" data-go="-1" type="button" aria-label="Previous question" ${first ? 'disabled' : ''}>${ARROW_L}</button>
        <button class="btn btn-quiet btn-sm btn-icon" data-go="1" type="button" aria-label="Next question" ${last ? 'disabled' : ''}>${ARROW_R}</button>
      </div>
    </div>
    <div class="qbody"></div>
    <div class="qfoot">
      <button class="btn btn-secondary btn-sm" data-go="-1" type="button" ${first ? 'disabled' : ''}>${ARROW_L}Previous</button>
      <span class="kbd-hint">${q.type === 'frq' ? '<kbd>←</kbd> <kbd>→</kbd> to move' : '<kbd>A</kbd>–<kbd>D</kbd> select · <kbd>Enter</kbd> check · <kbd>←</kbd> <kbd>→</kbd> move'}</span>
      <button class="btn btn-sm" data-go="1" type="button" ${last ? 'disabled' : ''}>Next${ARROW_R}</button>
    </div>`;
  const body = card.querySelector('.qbody');
  const prev = store[q.id];
  const onAnswer = (ok, pick) => {
    store[q.id] = { ok, pick }; save(); stats(); drawDots(qs);
    card.querySelector('.q-status').innerHTML = statusTag(q);
  };
  ctl = q.type === 'frq'
    ? renderFRQ(body, q, { onAnswer, previous: prev ? prev.ok : null })
    : renderMC(body, q, { onAnswer, previous: prev ? prev.pick : null, name: q.id });

  card.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go, qs)));
  drawDots(qs);
  if (!fromFilter) {
    const top = card.getBoundingClientRect().top;
    if (top < 56 || top > innerHeight * 0.6) card.scrollIntoView({ block: 'start' });
  }
}

function go(g, qs) {
  if (g === 'rand') {
    const pool = qs.map((x, i) => i).filter(i => i !== state.idx && !store[qs[i].id]);
    const from = pool.length ? pool : qs.map((x, i) => i).filter(i => i !== state.idx);
    if (from.length) state.idx = from[Math.floor(Math.random() * from.length)];
  } else state.idx += +g;
  render();
}

function drawDots(qs) {
  dots.innerHTML = '';
  qs.forEach((q, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = i + 1;
    const r = store[q.id];
    b.title = `${TOPICS[q.topic]}${r ? (r.ok ? ' · correct' : ' · incorrect') : ''}`;
    b.setAttribute('aria-label', `Question ${i + 1}, ${TOPICS[q.topic]}, ${r ? (r.ok ? 'correct' : 'incorrect') : 'unanswered'}`);
    if (r) b.classList.add(r.ok ? 'ok' : 'bad');
    if (i === state.idx) { b.classList.add('cur'); b.setAttribute('aria-current', 'true'); }
    b.addEventListener('click', () => { state.idx = i; render(); });
    dots.appendChild(b);
  });
}

$('reset').addEventListener('click', () => {
  if (!confirm('Clear all your saved practice answers?')) return;
  Object.keys(store).forEach(k => delete store[k]); save();
  QUESTIONS.forEach(q => delete q.order);
  render(true);
});

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest('input, textarea, select')) return;
  const k = e.key;
  if (k === 'ArrowRight') { card.querySelector('.qfoot [data-go="1"]:not(:disabled)')?.click(); return; }
  if (k === 'ArrowLeft') { card.querySelector('.qfoot [data-go="-1"]:not(:disabled)')?.click(); return; }
  if (!ctl || !ctl.count || ctl.revealed) return;
  const letter = LETTERS.indexOf(k.toUpperCase());
  const num = '12345'.indexOf(k);
  const idx = letter >= 0 ? letter : num;
  if (idx >= 0 && idx < ctl.count) {
    e.preventDefault(); ctl.select(idx);
    card.querySelectorAll('.choice')[idx]?.focus({ preventScroll: true });
  } else if (k === 'Enter' && !e.target.closest('button, a')) { e.preventDefault(); ctl.check(); }
});

render(true);
