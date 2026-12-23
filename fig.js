// Графики статьи: SVG по данным window.FIG. Тонкие линии, сетка-волосок, подписи концов, подсказка при наведении
// и с клавиатуры, под каждым графиком — таблица с теми же числами. Цвета берутся из CSS-переменных страницы.
(function () {
  'use strict';
  const F = window.FIG;
  const NS = 'http://www.w3.org/2000/svg';
  const fmt = (x) => Math.round(x).toLocaleString('en-US');
  const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function text(parent, x, y, s, cls, anchor) {
    const t = el('text', { x, y, class: cls || 'ax', 'text-anchor': anchor || 'start' }, parent);
    t.textContent = s;
    return t;
  }
  function linear(d0, d1, r0, r1) { return (v) => r0 + (v - d0) / (d1 - d0) * (r1 - r0); }
  // столбик: скруглённый 4 px конец у данных, прямой угол у основания; низкий столбик — без скругления
  function bar(parent, X, w, base, top, cls) {
    const h = base - top;
    const d = h >= 5 ? `M${X} ${base}V${top + 4}q0 -4 4 -4h${w - 8}q4 0 4 4V${base}Z` : `M${X} ${base}V${top}h${w}V${base}Z`;
    return el('path', { d, class: cls }, parent);
  }

  // ширина рисунка = настоящая ширина места в пикселях: при viewBox 680 телефон сжимал подписи осей до ~7 px
  function widthOf(host) { return Math.round(Math.min(680, Math.max(300, host.clientWidth - 22))); }

  // каркас: svg с полями, подсказка, таблица
  function frame(host, o) {
    const W = o.w || 680, H = o.h || 340, m = Object.assign({ l: 48, r: 24, t: 16, b: 40 }, o.m || {});
    const wrap = document.createElement('div');
    wrap.className = 'chart';
    host.appendChild(wrap);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.label, tabindex: '0' }, wrap);
    const tip = document.createElement('div');
    tip.className = 'tip';
    tip.hidden = true;
    wrap.appendChild(tip);
    return { svg, tip, wrap, W, H, m, x0: m.l, x1: W - m.r, y0: H - m.b, y1: m.t };
  }

  function table(host, caption, head, rows) {
    const d = document.createElement('details');
    d.className = 'data';
    const s = document.createElement('summary');
    s.textContent = 'Show the numbers';
    d.appendChild(s);
    const t = document.createElement('table');
    const cap = document.createElement('caption');
    cap.textContent = caption;
    t.appendChild(cap);
    const tr = document.createElement('tr');
    for (const h of head) { const th = document.createElement('th'); th.textContent = h; tr.appendChild(th); }
    t.appendChild(tr);
    for (const r of rows) {
      const row = document.createElement('tr');
      for (const c of r) { const td = document.createElement('td'); td.textContent = c; row.appendChild(td); }
      t.appendChild(row);
    }
    d.appendChild(t);
    host.appendChild(d);
  }

  function legend(host, items) {
    const d = document.createElement('div');
    d.className = 'legend';
    for (const it of items) {
      const s = document.createElement('span');
      const k = document.createElement('i');
      k.className = 'key ' + it.cls;
      s.appendChild(k);
      s.appendChild(document.createTextNode(it.name));
      d.appendChild(s);
    }
    host.insertBefore(d, host.firstChild);
  }

  // наведение: цели — точки по оси x; ближайшая по x, стрелки на клавиатуре шагают по ним
  function hover(f, targets, show) {
    const g = el('g', { class: 'hov' }, f.svg);
    let cur = -1;
    function pick(i) {
      if (i < 0 || i >= targets.length) return;
      cur = i;
      g.innerHTML = '';
      const html = show(targets[i], g);
      f.tip.innerHTML = html;
      f.tip.hidden = false;
      const box = f.svg.getBoundingClientRect(), k = box.width / f.W;
      const px = targets[i].x * k, tw = f.tip.offsetWidth;
      f.tip.style.left = Math.max(0, Math.min(box.width - tw, px + 12 > box.width - tw ? px - tw - 12 : px + 12)) + 'px';
      f.tip.style.top = Math.max(0, (targets[i].y != null ? targets[i].y : f.y1) * k - 10) + 'px';
    }
    function off() { cur = -1; g.innerHTML = ''; f.tip.hidden = true; }
    f.svg.addEventListener('pointermove', (e) => {
      const box = f.svg.getBoundingClientRect(), x = (e.clientX - box.left) / box.width * f.W;
      if (x < f.x0 - 20 || x > f.x1 + 20) return off();
      let best = 0, bd = Infinity;
      targets.forEach((t, i) => { const d = Math.abs(t.x - x); if (d < bd) { bd = d; best = i; } });
      pick(best);
    });
    f.svg.addEventListener('pointerleave', off);
    f.svg.addEventListener('blur', off);
    f.svg.addEventListener('focus', () => pick(cur < 0 ? targets.length - 1 : cur));
    f.svg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        pick(Math.max(0, Math.min(targets.length - 1, (cur < 0 ? targets.length - 1 : cur) + (e.key === 'ArrowRight' ? 1 : -1))));
      } else if (e.key === 'Escape') off();
    });
  }

  function gridY(f, ticks, y, fmtT) {
    for (const t of ticks) {
      el('line', { x1: f.x0, x2: f.x1, y1: y(t), y2: y(t), class: 'grid' }, f.svg);
      text(f.svg, f.x0 - 8, y(t) + 4, fmtT(t), 'ax', 'end');
    }
  }

  // ---------- 1. громкий провод: 64 траектории
  function traj(host) {
    const T = F.traj, n = T.steps.length, w = widthOf(host), narrow = w < 520;
    const f = frame(host, { w, label: 'Voltages of all 64 messages over training on the loudest wire', h: narrow ? 300 : 330, m: { l: 44, r: narrow ? 14 : 128 } });
    const lx = (s) => Math.log10(s), x = linear(0, 4, f.x0, f.x1), y = linear(-1, 1, f.y0, f.y1);
    gridY(f, [-1, 0, 1], y, (t) => (t > 0 ? '+' : t < 0 ? '−' : '') + Math.abs(t) + ' V');
    for (const s of [1, 10, 100, 1000, 10000]) text(f.svg, x(lx(s)), f.y0 + 22, fmt(s), 'ax', 'middle');
    text(f.svg, (f.x0 + f.x1) / 2, f.H - 4, 'training step (log scale)', 'ax', 'middle');
    const last = T.V[n - 1];
    let lo = 0, hi = 0;
    const lines = el('g', {}, f.svg);
    for (let m = 0; m < 64; m++) {
      const up = last[m] > 0;
      up ? hi++ : lo++;
      let d = '';
      for (let i = 0; i < n; i++) d += (i ? 'L' : 'M') + x(lx(T.steps[i])).toFixed(1) + ' ' + y(T.V[i][m]).toFixed(1);
      el('path', { d, class: 'traj ' + (up ? 'st2' : 'st1') }, lines);
    }
    if (!narrow) {
      text(f.svg, f.x1 + 10, y(1) + 5, `${hi} messages`, 'lab');
      text(f.svg, f.x1 + 10, y(1) + 22, 'end at +1 V', 'ax');
      text(f.svg, f.x1 + 10, y(-1) - 12, `${lo} messages`, 'lab');
      text(f.svg, f.x1 + 10, y(-1) + 5, 'end at −1 V', 'ax');
    }
    // на узком экране подписей концов нет места справа — счёт переезжает в легенду
    legend(host, [{ cls: 'k1', name: narrow ? `${lo} end at −1 V` : 'ends at −1 V' }, { cls: 'k2', name: narrow ? `${hi} end at +1 V` : 'ends at +1 V' }]);
    const targets = T.steps.map((s, i) => ({ x: x(lx(s)), i }));
    hover(f, targets, (t, g) => {
      el('line', { x1: t.x, x2: t.x, y1: f.y1, y2: f.y0, class: 'cross' }, g);
      const i = t.i;
      return `<b>Step ${fmt(T.steps[i])}</b><br>${T.levels[i] === 1 ? 'one blur, no levels yet' : T.levels[i] + ' levels'}<br>${Math.max(0, T.bits[i]).toFixed(2)} bits per pulse`;
    });
    const rows = [];
    for (let i = 0; i < n; i += Math.ceil(n / 14)) rows.push([fmt(T.steps[i]), T.levels[i], Math.max(0, T.bits[i]).toFixed(3), Math.min(...T.V[i]).toFixed(2), Math.max(...T.V[i]).toFixed(2)]);
    rows.push([fmt(T.steps[n - 1]), T.levels[n - 1], T.bits[n - 1].toFixed(3), Math.min(...last).toFixed(2), Math.max(...last).toFixed(2)]);
    table(host, 'Loudest wire (signal/noise 1.25): training snapshots', ['Step', 'Levels', 'Bits per pulse', 'Lowest voltage', 'Highest voltage'], rows);
  }

  // ---------- 2. развёртка: уровни против шума, сети и теория
  function sweep(host) {
    const S = F.sweep, w = widthOf(host), narrow = w < 520;
    const f = frame(host, { w, label: 'Number of voltage levels each trained pair used, against signal-to-noise ratio, with the theoretical optimum', h: narrow ? 320 : 340, m: { l: 40, r: 16 } });
    // верх — по самому большому счёту уровней, без прижима: 11 у сети нельзя рисовать как 9
    const top = Math.max(9, ...S.levels) + 0.5;
    const x = linear(1, 7.5, f.x0, f.x1), y = linear(1, top, f.y0, f.y1);
    gridY(f, Array.from({ length: Math.floor(top) - 1 }, (_, i) => i + 2), y, String);
    for (const r of [1, 2, 3, 4, 5, 6, 7]) text(f.svg, x(r), f.y0 + 22, String(r), 'ax', 'middle');
    text(f.svg, (f.x0 + f.x1) / 2, f.H - 4, narrow ? 'signal / noise (loud → quiet)' : 'signal / noise  (left: loud wire, right: quiet wire)', 'ax', 'middle');
    text(f.svg, f.x0 - 30, f.y1 - 4 + 8, 'levels', 'ax');
    // теория — ступеньки, пунктир вторым цветом текста: это мерка, а не ряд данных
    let d = '';
    S.th_ratio.forEach((r, i) => {
      const X = x(r), Y = y(S.th_K[i]);
      if (!i) d = `M${X} ${Y}`; else d += `H${X}V${Y}`;
    });
    d += `H${x(7.5)}`;
    el('path', { d, class: 'ref' }, f.svg);
    // по ratio — пары сетей
    const by = new Map();
    S.ratio.forEach((r, i) => { const k = r.toFixed(4); if (!by.has(k)) by.set(k, []); by.get(k).push(S.levels[i]); });
    const dots = el('g', {}, f.svg);
    const targets = [];
    for (const [k, lv] of by) {
      const r = +k, X = x(r);
      const uniq = [...new Set(lv)];
      for (const L of uniq) el('circle', { cx: X, cy: y(L), r: 4, class: 'dot1' }, dots);
      const ti = S.th_ratio.findIndex((q) => Math.abs(q - r) < 1e-6);
      targets.push({ x: X, y: y(Math.max(...lv)), r, lv, K: S.th_K[ti] });
    }
    // подпись мерки — в пустом углу слева сверху, с выноской к ступеньке: справа сверху её закрывали точки
    if (!narrow) {
      el('line', { x1: x(1.95), y1: y(5.75), x2: x(2.35), y2: y(3) - 3, class: 'leader' }, f.svg);
      text(f.svg, x(1.12), y(6.05), 'best possible (Smith, 1971)', 'lab');
    }
    legend(host, [{ cls: 'k1 dotkey', name: 'a trained pair' }, { cls: 'kref', name: 'best possible' }]);
    hover(f, targets, (t, g) => {
      el('line', { x1: t.x, x2: t.x, y1: f.y1, y2: f.y0, class: 'cross' }, g);
      return `<b>signal/noise ${t.r.toFixed(2)}</b><br>best possible: ${t.K} levels<br>trained pairs: ${t.lv.join(' and ')}`;
    });
    table(host, 'Levels used by each trained pair vs the optimum', ['Signal/noise', 'Best possible', 'Pair 1', 'Pair 2'],
      targets.map((t) => [t.r.toFixed(3), t.K, t.lv[0], t.lv[1] == null ? '' : t.lv[1]]));
  }

  // ---------- 3. цена энергии: две гистограммы напряжений
  function energy(host) {
    const E = F.energy, n = E.n, w = widthOf(host), narrow = w < 520;
    const f = frame(host, { w, label: 'Where the final voltages ended up, without and with a cost on energy', h: 420, m: { l: 44, r: 16, t: 24, b: 40 } });
    const x = linear(-1, 1, f.x0, f.x1), mid = (f.y0 + f.y1) / 2;
    const top = Math.max(...E.free, ...E.cost) / n;
    const panels = [{ key: 'free', name: 'Free to shout', y0: mid - 22, y1: f.y1 + 18, cls: 'b1' }, { key: 'cost', name: 'Every volt costs energy', y0: f.y0, y1: mid + 40, cls: 'b2' }];
    const targets = [];
    const bw = (f.x1 - f.x0) / 20;
    for (const p of panels) {
      const y = linear(0, top, p.y0, p.y1);
      el('line', { x1: f.x0, x2: f.x1, y1: p.y0, y2: p.y0, class: 'base' }, f.svg);
      for (const t of [0.1, 0.2]) if (t <= top) {
        el('line', { x1: f.x0, x2: f.x1, y1: y(t), y2: y(t), class: 'grid' }, f.svg);
        text(f.svg, f.x0 - 8, y(t) + 4, pct(t), 'ax', 'end');
      }
      text(f.svg, f.x0, p.y1 - 6, p.name, 'lab');
      E[p.key].forEach((c, k) => {
        if (!c) return;
        const X = f.x0 + k * bw + 1, w = Math.min(24, bw - 2), cx = X + (bw - 2 - w) / 2, Y = y(c / n);
        bar(f.svg, cx, w, p.y0, Y, p.cls);
        targets.push({ x: cx + w / 2, y: Y, k, c, p });
      });
    }
    for (const v of [-1, -0.5, 0, 0.5, 1]) text(f.svg, x(v), f.y0 + 22, (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + ' V', 'ax', 'middle');
    text(f.svg, (f.x0 + f.x1) / 2, f.H - 4, narrow ? 'voltage each message was sent at' : `voltage each message was sent at (${n} messages per panel, 4 trained pairs)`, 'ax', 'middle');
    // мерка теории: ровно 0 В у 39 % сообщений
    const yz = panels[1];
    el('line', { x1: x(0), x2: x(0), y1: yz.y0, y2: yz.y1 + 26, class: 'ref' }, f.svg);
    text(f.svg, x(0) + 8, yz.y1 + 28, narrow ? `theory: ${pct(E.theory.cost.zero)} at 0 V` : `theory: ${pct(E.theory.cost.zero)} at exactly 0 V`, 'ax');
    targets.sort((a, b) => a.x - b.x || a.p.y0 - b.p.y0);
    hover(f, targets, (t, g) => {
      el('rect', { x: t.x - bw / 2, y: t.p.y1, width: bw, height: t.p.y0 - t.p.y1, class: 'band' }, g);
      const a = (-1 + t.k * 0.1).toFixed(1), b = (-0.9 + t.k * 0.1).toFixed(1);
      return `<b>${t.p.name}</b><br>${a} to ${b} V<br>${t.c} of ${n} messages (${pct(t.c / n, 1)})`;
    });
    table(host, 'Final voltages, counted in 0.1 V bins (signal/noise 3.5)', ['From', 'To', 'Free to shout', 'Every volt costs'],
      E.bins.map((b, k) => [b.toFixed(1) + ' V', (b + 0.1).toFixed(1) + ' V', E.free[k], E.cost[k]]));
  }

  // ---------- 4. игра: точность на новых предметах
  function game(host) {
    const G = F.game, keys = [['K2', 's1', '2 letters × 12'], ['K8', 's2', '8 letters × 4'], ['K64', 's3', '64 letters × 2']];
    const w = widthOf(host), narrow = w < 520;
    const f = frame(host, { w, label: 'Accuracy on objects never seen in training, by alphabet', h: narrow ? 300 : 330, m: { l: 44, r: narrow ? 46 : 140 } });
    const x = linear(0, 16000, f.x0, f.x1), y = linear(0, 1, f.y0, f.y1);
    gridY(f, [0, 0.25, 0.5, 0.75, 1], y, (t) => pct(t));
    for (const s of [0, 4000, 8000, 12000, 16000]) text(f.svg, x(s), f.y0 + 22, fmt(s), 'ax', 'middle');
    text(f.svg, (f.x0 + f.x1) / 2, f.H - 4, 'training step', 'ax', 'middle');
    const ends = [];
    for (const [K, cls, name] of keys) {
      const g = G[K];
      let d = '';
      g.t.forEach((t, i) => { d += (i ? 'L' : 'M') + x(t).toFixed(1) + ' ' + y(g.newAcc[i]).toFixed(1); });
      el('path', { d, class: 'line ' + cls }, f.svg);
      const lx = x(g.t[g.t.length - 1]), ly = y(g.newAcc[g.newAcc.length - 1]);
      el('circle', { cx: lx, cy: ly, r: 4, class: 'end ' + cls }, f.svg);
      ends.push({ lx, ly, name, v: g.newAcc[g.newAcc.length - 1] });
    }
    for (const e of ends) {
      const tx = Math.max(e.lx + 10, f.x1 + 10);
      if (e.lx < f.x1 - 1) el('line', { x1: e.lx + 6, x2: tx - 4, y1: e.ly, y2: e.ly, class: 'leader' }, f.svg);
      text(f.svg, tx, e.ly + (narrow ? 5 : -2), pct(e.v), 'lab');
      if (!narrow) text(f.svg, tx, e.ly + 14, e.name, 'ax');
    }
    legend(host, keys.map(([, cls, name]) => ({ cls: 'k' + cls.slice(1), name })));
    const T = G.K8.t;
    const at = (g, t) => { const i = g.t.indexOf(t); return i < 0 ? null : g.newAcc[i]; };
    const targets = T.map((t) => ({ x: x(t), t }));
    hover(f, targets, (tg, g) => {
      el('line', { x1: tg.x, x2: tg.x, y1: f.y1, y2: f.y0, class: 'cross' }, g);
      const row = keys.map(([K, , name]) => { const v = at(G[K], tg.t); return `${name}: ${v == null ? (tg.t > G[K].t[G[K].t.length - 1] ? 'done' : '—') : pct(v)}`; });
      return `<b>Step ${fmt(tg.t)}</b><br>${row.join('<br>')}`;
    });
    table(host, 'Final accuracy, each of three runs', ['Alphabet', 'Seen objects', 'Never-seen objects'],
      keys.map(([K, , name]) => [name, G[K].finalSeen.map((v) => pct(v)).join(' / '), G[K].finalNew.map((v) => pct(v)).join(' / ')]));
  }

  // ---------- 5. стена: чем кончились попытки
  function wall(host) {
    const Wd = F.wall, cats = [22, 23, 24, 25, 26, 27, 28], w = widthOf(host), narrow = w < 520;
    const f = frame(host, { w, label: 'Best distance reached by each of the search runs, against the proven maximum of 28', h: 300, m: { l: 50, r: 16, t: 24 } });
    const bandW = (f.x1 - f.x0) / cats.length, cx = (c) => f.x0 + (cats.indexOf(c) + 0.5) * bandW;
    const y = linear(0, 60000, f.y0, f.y1);
    gridY(f, [0, 20000, 40000, 60000], y, (t) => (t ? t / 1000 + 'K' : '0'));
    for (const c of cats) text(f.svg, cx(c), f.y0 + 22, String(c), 'ax', 'middle');
    text(f.svg, (f.x0 + f.x1) / 2, f.H - 4, narrow ? 'closest two codewords differ in… (higher is better)' : 'smallest difference between any two of the 4,096 codewords (higher is better)', 'ax', 'middle');
    const targets = [];
    for (const c of cats) {
      const v = Wd.runs[c] || 0;
      if (!v) continue;
      const w = 24, X = cx(c) - w / 2, Y = y(v);
      bar(f.svg, X, w, f.y0, Y, 'b1');
      text(f.svg, cx(c), Y - 8, fmt(v), 'lab', 'middle');
      targets.push({ x: cx(c), y: Y, c, v });
    }
    el('line', { x1: cx(28), x2: cx(28), y1: f.y0, y2: f.y1 + 30, class: 'ref' }, f.svg);
    text(f.svg, cx(28) - 8, f.y1 + 20, 'Kerdock, 1972: 28', 'lab', 'end');
    text(f.svg, cx(28) - 8, f.y1 + 36, 'proven maximum', 'ax', 'end');
    targets.push({ x: cx(28), y: f.y1 + 30, c: 28, v: 0, ref: true });
    hover(f, targets, (t) => t.ref
      ? `<b>28</b><br>Kerdock code, 1972<br>no 4,096 words of 64 bits can do better`
      : `<b>Reached ${t.c}</b><br>${fmt(t.v)} of ${fmt(Wd.total)} runs (${pct(t.v / Wd.total, 1)})`);
    table(host, `Search runs in ${Math.round(Wd.sec / 60)} minutes: best distance reached`, ['Distance', 'Runs'],
      cats.map((c) => [c === 28 ? '28 (Kerdock, 1972)' : String(c), fmt(Wd.runs[c] || 0)]));
  }

  const make = { traj, sweep, energy, game, wall };
  // перерисовка при смене ширины (поворот телефона): рисунок строится под настоящие пиксели места
  let lastW = 0, rt = 0;
  function render() {
    const wNow = document.querySelector('article').clientWidth;
    if (wNow === lastW) return;
    lastW = wNow;
    for (const host of document.querySelectorAll('[data-fig]')) { host.innerHTML = ''; make[host.dataset.fig](host); }
  }
  render();
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 150); });
})();
