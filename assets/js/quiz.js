// Shared question components: multiple choice (select, then check) and free response.
export const LETTERS = ['A', 'B', 'C', 'D', 'E'];

export function typeset(el) {
  if (window.renderMathInElement) {
    window.renderMathInElement(el, {
      delimiters: [
        { left: '\\[', right: '\\]', display: true },
        { left: '\\(', right: '\\)', display: false },
      ],
      throwOnError: false,
    });
  }
}

const ICON = {
  check: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>',
  cross: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9"/></svg>',
};
export { ICON };

function shuffle(n) {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function addFigure(host, q) {
  if (!q.fig) return;
  const fig = document.createElement('div'); fig.className = 'qfig';
  const cv = document.createElement('canvas');
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Graph for this question');
  fig.appendChild(cv);
  host.appendChild(fig);
  import('./viz2d.js').then(m => m.staticFigure(cv, q.fig));
}

/* Multiple choice. The student selects a choice, then presses "Check answer".
   onAnswer(correct, pickedChoiceIndex) fires once. Returns a small controller. */
export function renderMC(host, q, { onAnswer = () => {}, previous = null, shuffleChoices = true, name = 'q' } = {}) {
  const order = q.order || (q.order = shuffleChoices && !q.fixed ? shuffle(q.choices.length) : [...q.choices.keys()]);
  host.innerHTML = '';
  const stem = document.createElement('div');
  stem.className = 'stem';
  stem.id = `${name}-stem`;
  stem.innerHTML = q.stem;
  host.appendChild(stem);
  addFigure(host, q);

  const list = document.createElement('div');
  list.className = 'choices';
  list.setAttribute('role', 'radiogroup');
  list.setAttribute('aria-labelledby', stem.id);
  let picked = null, revealed = false;

  const btns = order.map((ci, k) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'choice';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', 'false');
    b.tabIndex = k === 0 ? 0 : -1;
    b.innerHTML = `<span class="letter">${LETTERS[k]}</span><span class="body">${q.choices[ci].replace(/\\tfrac/g, '\\dfrac')}</span><span class="mark"></span>`;
    b.dataset.ci = ci;
    list.appendChild(b);
    return b;
  });
  host.appendChild(list);

  const actions = document.createElement('div');
  actions.className = 'q-actions';
  actions.innerHTML = `<button type="button" class="btn" disabled>Check answer</button><span class="hint">Select an answer</span>`;
  host.appendChild(actions);
  const checkBtn = actions.querySelector('.btn'), hint = actions.querySelector('.hint');

  const fb = document.createElement('div');
  fb.className = 'feedback';
  fb.hidden = true;
  fb.setAttribute('aria-live', 'polite');
  host.appendChild(fb);

  function select(k) {
    if (revealed || k < 0 || k >= btns.length) return;
    picked = +btns[k].dataset.ci;
    btns.forEach((b, i) => { b.setAttribute('aria-checked', i === k ? 'true' : 'false'); b.tabIndex = i === k ? 0 : -1; });
    checkBtn.disabled = false;
    hint.textContent = '';
  }

  function reveal(p) {
    revealed = true;
    const right = p === q.answer;
    const correctLetter = LETTERS[order.indexOf(q.answer)];
    btns.forEach(b => {
      b.disabled = true;
      const ci = +b.dataset.ci;
      b.setAttribute('aria-checked', ci === p ? 'true' : 'false');
      if (ci === q.answer) { b.classList.add('is-correct'); b.querySelector('.mark').innerHTML = ICON.check; }
      else if (ci === p) { b.classList.add('is-wrong'); b.querySelector('.mark').innerHTML = ICON.cross; }
      else b.classList.add('is-dim');
    });
    actions.hidden = true;
    fb.innerHTML = `<div class="verdict ${right ? 'ok' : 'bad'}">${right ? ICON.check : ICON.cross}<span>${right ? 'Correct' : 'Incorrect'}</span>${right ? '' : `<span class="sub">The answer is ${correctLetter}.</span>`}</div>`
      + `<div class="solution"><div class="sol-label">Solution</div>${q.solution}</div>`;
    fb.hidden = false;
    typeset(fb);
    return right;
  }

  function check() {
    if (revealed || picked == null) return;
    onAnswer(reveal(picked), picked);
  }

  btns.forEach((b, k) => {
    b.addEventListener('click', () => select(k));
    b.addEventListener('keydown', (e) => {
      const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (dir) {
        e.preventDefault(); e.stopPropagation();
        const n = (k + dir + btns.length) % btns.length; select(n); btns[n].focus();
      } else if (e.key === 'Enter' && picked != null) { e.preventDefault(); e.stopPropagation(); check(); }
    });
  });
  checkBtn.addEventListener('click', check);

  if (previous != null) reveal(previous);
  typeset(host);
  return { select, check, get revealed() { return revealed; }, count: btns.length };
}

/* Free response: each part has its own solution reveal, then a self-mark. */
export function renderFRQ(host, q, { onAnswer = () => {}, previous = null } = {}) {
  host.innerHTML = '';
  const stem = document.createElement('div'); stem.className = 'stem'; stem.innerHTML = q.stem; host.appendChild(stem);
  addFigure(host, q);
  const ol = document.createElement('ol'); ol.className = 'frq-parts';
  q.parts.forEach((p, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="pl">(${String.fromCharCode(97 + i)})</span><div><div class="pq">${p.q}</div>`
      + `<button type="button" class="btn btn-secondary btn-sm reveal" aria-expanded="false">Show solution</button>`
      + `<div class="solution"><div class="sol-label">Solution</div>${p.sol}</div></div>`;
    const btn = li.querySelector('.reveal'), sol = li.querySelector('.solution');
    btn.addEventListener('click', () => {
      const open = sol.classList.toggle('show');
      btn.textContent = open ? 'Hide solution' : 'Show solution';
      btn.setAttribute('aria-expanded', open);
    });
    ol.appendChild(li);
  });
  host.appendChild(ol);
  const mark = document.createElement('div'); mark.className = 'selfmark';
  mark.innerHTML = `<span class="lbl">After checking every part, mark yourself:</span>`
    + `<button type="button" class="btn btn-secondary btn-sm" data-v="1" aria-pressed="false">I got it all</button>`
    + `<button type="button" class="btn btn-secondary btn-sm" data-v="0" aria-pressed="false">I missed something</button>`;
  host.appendChild(mark);
  const btns = [...mark.querySelectorAll('button')];
  const set = (v) => btns.forEach(b => { const on = b.dataset.v === String(v); b.classList.toggle('is-selected', on); b.setAttribute('aria-pressed', on); });
  btns.forEach(b => b.addEventListener('click', () => { set(+b.dataset.v); onAnswer(b.dataset.v === '1'); }));
  if (previous != null) set(previous ? 1 : 0);
  typeset(host);
  return { select() {}, check() {}, revealed: false, count: 0 };
}
