// Живая демонстрация: ползунок шума, «учить с нуля», 64 точки сползаются в уровни. Учится только говорящий
// (см. demo-core.js), поэтому прогон занимает пару секунд; каждое нажатие — новое зерно, раскладка может отличаться.
(function () {
  'use strict';
  const host = document.getElementById('demo');
  if (!host || !window.WireDemo) return;
  const T = window.FIG.demoTheory;
  const $ = (s) => host.querySelector(s);
  const slider = $('#d-noise'), out = $('#d-noise-out'), btn = $('#d-train'), cv = $('#d-canvas'), read = $('#d-read');
  const ctx = cv.getContext('2d');
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tr = null, raf = 0, seed = 1;

  function theory(r) {
    let i = 0;
    while (i < T.ratio.length - 1 && T.ratio[i + 1] <= r + 1e-9) i++;
    return { K: T.K[i], bits: T.bits[i] };
  }
  function css(name) { return getComputedStyle(host).getPropertyValue(name).trim(); }
  function label(r) { return r < 1.67 ? 'loud' : r < 4 ? 'medium' : r < 6.5 ? 'quiet' : 'very quiet'; }

  function size() {
    const w = cv.clientWidth, h = cv.clientHeight, k = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(w * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
    ctx.setTransform(k, 0, 0, k, 0, 0);
    return { w, h };
  }

  function draw() {
    const { w, h } = size();
    ctx.clearRect(0, 0, w, h);
    const ink2 = css('--text-secondary'), grid = css('--grid'), s1 = css('--series-1');
    const L = 34, R = w - 14, X = (v) => L + (v + 1) / 2 * (R - L);
    const top = 26, mid = h * 0.66, bot = h - 26;
    ctx.font = '12px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = ink2;
    ctx.strokeStyle = grid;
    ctx.lineWidth = 1;
    for (const v of [-1, 0, 1]) {
      ctx.beginPath(); ctx.moveTo(X(v) + 0.5, top); ctx.lineTo(X(v) + 0.5, bot); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillText((v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + ' V', X(v), h - 8);
    }
    ctx.textAlign = 'left';
    // подписи — над полосами, а не в них: точки уровня −1 В стоят у самого левого края
    ctx.fillText('64 messages, sorted by voltage', L, 14);
    ctx.fillText('what the receiver sees', L + 4, mid + 22);
    if (!tr) return;
    const v = Array.from(tr.volts()).sort((a, b) => a - b);
    // точки: строка — сообщение, x — его напряжение; уровни — это вертикальные столбики точек
    ctx.fillStyle = s1;
    const y0 = top + 4, y1 = mid - 10;
    v.forEach((q, i) => { ctx.beginPath(); ctx.arc(X(q), y0 + (y1 - y0) * i / 63, 2.6, 0, 7); ctx.fill(); });
    // принятое: сумма 64 колоколов шума
    const sig = tr.sigma, N = 220, ys = [];
    let mx = 0;
    for (let k = 0; k <= N; k++) {
      const y = -1.25 + 2.5 * k / N;
      let s = 0;
      for (const q of v) { const d = (y - q) / sig; s += Math.exp(-0.5 * d * d); }
      ys.push(s); if (s > mx) mx = s;
    }
    const by0 = mid + 30, by1 = bot - 2, XX = (y) => L + (y + 1.25) / 2.5 * (R - L) * 1;
    ctx.save();
    ctx.beginPath(); ctx.rect(L, by0 - 4, R - L, by1 - by0 + 6); ctx.clip();
    ctx.beginPath();
    ys.forEach((s, k) => { const px = XX(-1.25 + 2.5 * k / N) * 1, py = by1 - (by1 - by0) * s / mx; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.strokeStyle = s1; ctx.lineWidth = 2; ctx.stroke();
    ctx.lineTo(R + 40, by1); ctx.lineTo(L - 40, by1); ctx.closePath();
    ctx.globalAlpha = 0.1; ctx.fillStyle = s1; ctx.fill();
    ctx.restore();
  }

  function readout(final) {
    const r = +slider.value, th = theory(r);
    if (!tr) { read.textContent = `Best possible on this wire: ${th.K} levels, ${th.bits.toFixed(2)} bits per pulse. Press the button.`; return; }
    const lv = tr.levels().length, b = tr.bits();
    read.textContent = `Step ${tr.step.toLocaleString('en-US')} of ${tr.total.toLocaleString('en-US')} · ${lv === 1 ? 'one blur' : lv + ' levels'} · ${b.toFixed(2)} bits per pulse` +
      ` · best possible: ${th.K} levels, ${th.bits.toFixed(2)} bits` + (final ? ` · reached ${Math.min(100, b / th.bits * 100).toFixed(1)}%` : '');
  }

  function run() {
    cancelAnimationFrame(raf);
    seed = (seed * 48271 + Math.floor(Math.random() * 1e6)) % 2147483647 || 7;
    tr = window.WireDemo.makeTrainer(+slider.value, seed);
    btn.textContent = 'Train again';
    if (reduce) {
      while (tr.step < tr.total) tr.trainStep();
      draw(); readout(true); return;
    }
    const tick = () => {
      for (let i = 0; i < 12 && tr.step < tr.total; i++) tr.trainStep();
      draw();
      readout(tr.step >= tr.total);
      if (tr.step < tr.total) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  slider.addEventListener('input', () => {
    const r = +slider.value;
    out.textContent = `${r.toFixed(2)} (${label(r)})`;
    cancelAnimationFrame(raf);
    tr = null;
    btn.textContent = 'Train from scratch';
    draw(); readout(false);
  });
  btn.addEventListener('click', run);
  window.addEventListener('resize', draw);
  slider.dispatchEvent(new Event('input'));
})();
