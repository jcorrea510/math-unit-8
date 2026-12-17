// Shared multiple-choice + free-response rendering.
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

function shuffle(n) {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* Render one MC question into `host`. onAnswer(correct:boolean) fires once. */
export function renderMC(host, q, { onAnswer = () => {}, previous = null, shuffleChoices = true } = {}) {
  const order = q.order || (q.order = shuffleChoices && !q.fixed ? shuffle(q.choices.length) : [...q.choices.keys()]);
  host.innerHTML = '';
  const stem = document.createElement('div');
  stem.className = 'stem';
  stem.innerHTML = q.stem;
  host.appendChild(stem);
  if (q.fig && host.dataset.figHost !== 'none') {
    const fig = document.createElement('div'); fig.className = 'qfig';
    const cv = document.createElement('canvas'); fig.appendChild(cv);
    host.appendChild(fig);
    import('./viz2d.js').then(m => m.staticFigure(cv, q.fig));
  }
  const list = document.createElement('div');
  list.className = 'choices';
  const btns = order.map((ci, k) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'choice';
    b.innerHTML = `<span class="letter">${LETTERS[k]}</span><span>${q.choices[ci].replace(/\\tfrac/g, '\\dfrac')}</span>`;
    b.dataset.ci = ci;
    list.appendChild(b);
    return b;
  });
  host.appendChild(list);
  const ex = document.createElement('div');
  ex.className = 'explain';
  host.appendChild(ex);

  function reveal(picked) {
    const right = picked === q.answer;
    btns.forEach(b => {
      b.disabled = true;
      const ci = +b.dataset.ci;
      if (ci === q.answer) b.classList.add('correct');
      else if (ci === picked) b.classList.add('wrong');
      else b.classList.add('dim');
    });
    ex.innerHTML = `<span class="verdict ${right ? 'good' : 'bad'}">${right ? 'Correct' : 'Not quite'}</span>${q.solution}`;
    ex.classList.add('show');
    typeset(ex);
    return right;
  }
  btns.forEach(b => b.addEventListener('click', () => onAnswer(reveal(+b.dataset.ci), +b.dataset.ci)));
  if (previous != null) reveal(previous);
  typeset(host);
}

/* Free-response: parts with reveal buttons, then a self-mark. */
export function renderFRQ(host, q, { onAnswer = () => {}, previous = null } = {}) {
  host.innerHTML = '';
  const stem = document.createElement('div'); stem.className = 'stem'; stem.innerHTML = q.stem; host.appendChild(stem);
  if (q.fig) {
    const fig = document.createElement('div'); fig.className = 'qfig';
    const cv = document.createElement('canvas'); fig.appendChild(cv); host.appendChild(fig);
    import('./viz2d.js').then(m => m.staticFigure(cv, q.fig));
  }
  const ol = document.createElement('ol'); ol.className = 'frq-parts';
  q.parts.forEach(p => {
    const li = document.createElement('li');
    li.innerHTML = `<div>${p.q}</div><button type="button" class="btn ghost small" style="margin-top:.7rem">Show solution</button><div class="sol">${p.sol}</div>`;
    const btn = li.querySelector('button'), sol = li.querySelector('.sol');
    btn.addEventListener('click', () => { sol.classList.toggle('show'); btn.textContent = sol.classList.contains('show') ? 'Hide solution' : 'Show solution'; });
    ol.appendChild(li);
  });
  host.appendChild(ol);
  const mark = document.createElement('div'); mark.className = 'selfmark';
  mark.innerHTML = `<span>Check every part, then mark yourself:</span><button type="button" class="btn small" data-v="1">Got it all</button><button type="button" class="btn ghost small" data-v="0">Missed something</button>`;
  host.appendChild(mark);
  const btns = [...mark.querySelectorAll('button')];
  const set = (v) => btns.forEach(b => { b.classList.toggle('ghost', b.dataset.v !== String(v)); });
  btns.forEach(b => b.addEventListener('click', () => { set(+b.dataset.v); onAnswer(b.dataset.v === '1'); }));
  if (previous != null) set(previous ? 1 : 0); else btns.forEach(b => b.classList.add('ghost'));
  typeset(host);
}
