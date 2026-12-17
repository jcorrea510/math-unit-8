import { QUESTIONS } from './questions.js';
import { QUIZZES } from './learn-data.js';
import { typeset } from './quiz.js';
import { sliceStack } from './viz3d.js';

typeset(document.querySelector('.outline'));
sliceStack(document.querySelector('.home-fig'), { hero: true });

const learn = JSON.parse(localStorage.getItem('u8-learn') || '{}');
const bank = JSON.parse(localStorage.getItem('u8-bank') || '{}');
const QUIZ_OF = { idea: 'idea', avg: 'avg', motion: 'motion', accum: 'accum', 'area-dx': 'areadx', 'area-dy': 'aready',
  cross: 'cross', disk: 'disk', washer: 'washer', arc: 'arc', final: 'final' };

let firstUnfinished = null;
document.querySelectorAll('.unit-row').forEach(row => {
  const topic = row.dataset.topic;
  if (topic) {
    const n = QUESTIONS.filter(q => q.topic === topic).length;
    row.querySelector('.q-count').textContent = `${n} practice`;
  }
  const key = QUIZ_OF[row.dataset.lesson];
  const dot = row.querySelector('.status-dot');
  if (!key) return;
  const qs = QUIZZES[key];
  const done = qs.filter((_, i) => learn[`${key}.${i}`] != null).length;
  if (done === qs.length) { dot.classList.add('done'); dot.setAttribute('aria-label', 'Quick check complete'); }
  else if (done) { dot.classList.add('part'); dot.setAttribute('aria-label', 'Quick check started'); }
  if (done < qs.length && !firstUnfinished) firstUnfinished = row;
});

const answeredLearn = Object.keys(learn).length, answeredBank = Object.keys(bank).length;
if (answeredLearn || answeredBank) {
  const c = document.getElementById('continue');
  const parts = [];
  if (firstUnfinished) parts.push(`Continue with <a href="${firstUnfinished.getAttribute('href')}">${firstUnfinished.querySelector('.t').innerHTML}</a>`);
  parts.push(`${answeredBank} of ${QUESTIONS.length} practice questions answered`);
  c.innerHTML = parts.join(' · ');
  c.hidden = false;
  typeset(c);
}
