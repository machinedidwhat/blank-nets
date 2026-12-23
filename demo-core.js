// Ядро живой демонстрации: учится только «говорящий» — 64 числа, по одному напряжению на сообщение.
// «Слушает» формула: идеальный приёмник знает уровень шума и считает, какое сообщение вероятнее всего.
// В настоящих опытах учились обе сети; здесь приёмник честно заменён на предел, чтобы учёба шла за секунды
// в браузере, и это сказано в статье. Шум — свой генератор с зерном: у одного зерна каждый запуск одинаков.
(function (root) {
  'use strict';
  const M = 64;

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeTrainer(ratio, seed) {
    const rnd = rng(seed || 1);
    const gauss = () => {
      let u = 0;
      while (u === 0) u = rnd();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
    };
    const sigma = 1 / ratio, s2 = sigma * sigma;
    // старт «пустой»: все сообщения почти на одном напряжении — говорить ещё нечем
    const w = Float64Array.from({ length: M }, () => 0.05 * gauss());
    const mA = new Float64Array(M), vA = new Float64Array(M);
    const v = new Float64Array(M), g = new Float64Array(M), p = new Float64Array(M);
    let step = 0;
    const B = 192, total = 2400;

    function volts() {
      for (let j = 0; j < M; j++) v[j] = Math.tanh(w[j]);
      return v;
    }

    function trainStep() {
      volts();
      g.fill(0);
      for (let b = 0; b < B; b++) {
        const m = Math.floor(rnd() * M);
        const y = v[m] + sigma * gauss();
        let mx = -Infinity;
        for (let j = 0; j < M; j++) { const d = y - v[j]; p[j] = -d * d / (2 * s2); if (p[j] > mx) mx = p[j]; }
        let z = 0;
        for (let j = 0; j < M; j++) { p[j] = Math.exp(p[j] - mx); z += p[j]; }
        let dy = 0;
        for (let j = 0; j < M; j++) {
          const q = p[j] / z - (j === m ? 1 : 0);
          const dl = (y - v[j]) / s2;     // производная логита j по v_j; по y — та же с минусом
          g[j] += q * dl;
          dy -= q * dl;
        }
        g[m] += dy;                         // y = v_m + шум: ошибка доходит и через сам сигнал
      }
      const lr = 0.08 * (0.5 * (1 + Math.cos(Math.PI * Math.min(1, step / total)))) + 0.002;
      step++;
      for (let j = 0; j < M; j++) {
        const gw = g[j] / B * (1 - v[j] * v[j]);
        mA[j] = 0.9 * mA[j] + 0.1 * gw;
        vA[j] = 0.999 * vA[j] + 0.001 * gw * gw;
        const mh = mA[j] / (1 - Math.pow(0.9, step)), vh = vA[j] / (1 - Math.pow(0.999, step));
        w[j] -= lr * mh / (Math.sqrt(vh) + 1e-8);
      }
    }

    // взаимная информация I(сообщение; принятое) в битах — численно по сетке, без выборки
    function bits() {
      volts();
      const lo = -1 - 6 * sigma, hi = 1 + 6 * sigma, N = 1400, dy = (hi - lo) / N;
      const c = 1 / Math.sqrt(2 * Math.PI * s2);
      let hY = 0;
      for (let k = 0; k <= N; k++) {
        const y = lo + k * dy;
        let f = 0;
        for (let j = 0; j < M; j++) { const d = y - v[j]; f += Math.exp(-d * d / (2 * s2)); }
        f *= c / M;
        if (f > 1e-300) hY -= f * Math.log2(f) * dy;
      }
      const hN = 0.5 * Math.log2(2 * Math.PI * Math.E * s2);
      return Math.max(0, hY - hN);
    }

    // уровни — то же правило, что в исследовании: соседние напряжения дальше σ/2 — разные уровни
    function levels() {
      const s = Array.from(volts()).sort((a, b) => a - b);
      const out = [[s[0]]];
      for (let i = 1; i < M; i++) {
        if (s[i] - s[i - 1] > sigma / 2) out.push([s[i]]); else out[out.length - 1].push(s[i]);
      }
      return out.map((grp) => ({ v: grp.reduce((a, x) => a + x, 0) / grp.length, n: grp.length }));
    }

    return { trainStep, volts, bits, levels, sigma, get step() { return step; }, total };
  }

  root.WireDemo = { makeTrainer, M };
})(typeof window !== 'undefined' ? window : globalThis);
