// "Calibrating the lower bound": sent_scores.bin holds, for 7 hours, the sorted scan errors s = U/V - 1 of all 70,046
// queries of the high-load sweep (log-coded uint16). Drawing n sentinels uniformly (140 or 400), q-hat is the m-th (133rd or 371st) smallest
// sentinel error and L = U/(1 + q-hat); a query is covered when V >= L - tol V, i.e. s <= (1 + q-hat)(1 + tol) - 1.
// Coverage is over the non-sentinel queries; certified when q-hat <= tau.
(function () {
  "use strict";
  const root = document.getElementById("sent-demo");
  if (!root) return;
  const C = { dark: "#1F4E79", light: "#BDD7EE", red: "#C0392B", redL: "#F4D6D2", orange: "#E69F00", V: "#9a9a9a" };
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const mk = (p, tag, at, text) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (text !== undefined) e.textContent = text; p.appendChild(e); return e; };
  const fmt = (x, d = 1) => x.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
  let M, S = [], N = 0, n = 140, m = 133, hk = 5, draw = null, reps = [], seed = 7;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

  const cur = () => M.by_n[n];                       // the sweep's own draw with the first n sentinels of each hour

  // sample n distinct ranks (Floyd), return sorted
  function sampleRanks() {
    const set = new Set();
    for (let j = N - n; j < N; j++) { const r = Math.floor(rnd() * (j + 1)); set.add(set.has(r) ? j : r); }
    return [...set].sort((a, b) => a - b);
  }
  function upper(s, x) { let lo = 0, hi = s.length; while (lo < hi) { const md = (lo + hi) >> 1; if (s[md] <= x) lo = md + 1; else hi = md; } return lo; }
  function calib(ranks) {
    const s = S[hk], q = s[ranks[m - 1]], thr = (1 + q) * (1 + M.tol) - 1;
    const below = upper(s, thr), sentBelow = ranks.filter(r => r < below).length;
    return { q, cov: (below - sentBelow) / (N - n) };
  }

  // ---------- CDF panel
  const CW = 560, CH = 300, P = { l: 52, r: 14, t: 12, b: 44 }, X0 = -7, X1 = 0, Y0 = 0.5;
  const lx = s => Math.log10(Math.max(s, 10 ** X0));
  const x = s => P.l + (CW - P.l - P.r) * (lx(s) - X0) / (X1 - X0);
  const y = f => P.t + (CH - P.t - P.b) * (1 - (Math.max(f, Y0) - Y0) / (1 - Y0));
  function cdf() {
    const svg = $("sent-cdf"); svg.innerHTML = "";
    const s = S[hk];
    mk(svg, "defs", {}).innerHTML = `<clipPath id="sent-clip"><rect x="${P.l}" y="${P.t - 2}" width="${CW - P.l - P.r + 2}" height="${CH - P.t - P.b + 2}"/></clipPath>`;
    for (let e = X0; e <= X1; e++) {
      mk(svg, "line", { x1: x(10 ** e), y1: CH - P.b, x2: x(10 ** e), y2: CH - P.b + 4, stroke: "#999" });
      const lab = e === X0 ? "\u2264 10" : e === 0 ? "100%" : "10";
      const t = mk(svg, "text", { x: x(10 ** e), y: CH - P.b + 18, "text-anchor": "middle", class: "tick" }, lab);
      if (e !== 0) { const sp = document.createElementNS(NS, "tspan"); sp.setAttribute("dy", "-0.45em"); sp.setAttribute("font-size", "75%"); sp.textContent = "\u2212" + (-e); t.appendChild(sp); }
    }
    mk(svg, "text", { x: (P.l + CW - P.r) / 2, y: CH - 6, "text-anchor": "middle", class: "tick" }, "scan error U/V \u2212 1 (log scale)");
    [0.5, 0.6, 0.7, 0.8, 0.9, 1].forEach(f => { mk(svg, "line", { x1: P.l - 4, y1: y(f), x2: P.l, y2: y(f), stroke: "#999" }); mk(svg, "text", { x: P.l - 7, y: y(f) + 4, "text-anchor": "end", class: "tick" }, f.toFixed(1)); });
    mk(svg, "line", { x1: P.l, y1: CH - P.b, x2: CW - P.r, y2: CH - P.b, stroke: "#999" });
    mk(svg, "line", { x1: P.l, y1: P.t, x2: P.l, y2: CH - P.b, stroke: "#999" });
    mk(svg, "text", { x: 12, y: (P.t + CH - P.b) / 2, transform: `rotate(-90 12 ${(P.t + CH - P.b) / 2})`, "text-anchor": "middle", class: "tick" }, "fraction with error \u2264 x");
    // tau and target
    mk(svg, "line", { x1: x(M.tau), y1: P.t, x2: x(M.tau), y2: CH - P.b, stroke: C.V, "stroke-dasharray": "2 3" });
    mk(svg, "text", { x: x(M.tau) + 4, y: CH - P.b - 26, class: "tick" }, "\u03c4 = 0.1%");
    mk(svg, "line", { x1: P.l, y1: y(cur().target), x2: CW - P.r, y2: y(cur().target), stroke: C.V, "stroke-dasharray": "2 3" });
    mk(svg, "text", { x: CW - P.r - 2, y: y(cur().target) + 14, "text-anchor": "end", class: "tick" }, "target " + fmt(cur().target, 3));
    // population CDF (all queries)
    const g = mk(svg, "g", { "clip-path": "url(#sent-clip)" });
    let d = `M${x(10 ** X0)},${y(upper(s, 10 ** X0) / N)}`;
    for (let k = 0; k <= 300; k++) { const e = X0 + (X1 - X0) * k / 300, v = 10 ** e; d += `L${x(v).toFixed(1)},${y(upper(s, v) / N).toFixed(1)}`; }
    mk(g, "path", { d, fill: "none", stroke: C.V, "stroke-width": 3.2 });
    if (!draw) return;
    // sentinel empirical CDF (staircase) and q-hat
    const sv = draw.ranks.map(r => s[r]);
    let sd = `M${x(10 ** X0)},${y(0)}`;
    sv.forEach((v, i) => { sd += `L${x(v).toFixed(1)},${y(i / n).toFixed(1)}L${x(v).toFixed(1)},${y((i + 1) / n).toFixed(1)}`; });
    sd += `L${x(1)},${y(1)}`;
    mk(g, "path", { d: sd, fill: "none", stroke: C.dark, "stroke-width": 1.6 });
    sv.forEach(v => mk(svg, "line", { x1: x(v), y1: CH - P.b - 1, x2: x(v), y2: CH - P.b - 8, stroke: C.dark, "stroke-width": 1 }));
    const qx = x(draw.q);
    mk(svg, "line", { x1: qx, y1: P.t, x2: qx, y2: CH - P.b, stroke: C.red, "stroke-width": 1.6 });
    mk(svg, "line", { x1: P.l, y1: y(m / n), x2: qx, y2: y(m / n), stroke: C.dark, "stroke-dasharray": "4 3" });
    mk(svg, "line", { x1: qx, y1: y(draw.cov), x2: P.l, y2: y(draw.cov), stroke: C.red, "stroke-dasharray": "4 3" });
    mk(svg, "circle", { cx: qx, cy: y(draw.cov), r: 4.5, fill: C.red });
    mk(svg, "circle", { cx: qx, cy: y(m / n), r: 3.5, fill: C.dark });
    mk(svg, "text", { x: qx + 6, y: CH - P.b - 12, class: "tick", fill: C.red }, "q\u0302");
  }

  // ---------- repeated draws
  const RW = 560, RH = 120, RP = { l: 52, r: 14, t: 8, b: 34 }, C0 = 0.86, C1 = 1;
  function repeats() {
    const svg = $("sent-reps"); svg.innerHTML = "";
    const rx = c => RP.l + (RW - RP.l - RP.r) * (Math.min(Math.max(c, C0), C1) - C0) / (C1 - C0);
    mk(svg, "line", { x1: RP.l, y1: RH - RP.b, x2: RW - RP.r, y2: RH - RP.b, stroke: "#999" });
    for (let c = C0; c <= C1 + 1e-9; c += 0.02) { mk(svg, "line", { x1: rx(c), y1: RH - RP.b, x2: rx(c), y2: RH - RP.b + 4, stroke: "#999" }); mk(svg, "text", { x: rx(c), y: RH - RP.b + 17, "text-anchor": "middle", class: "tick" }, c.toFixed(2)); }
    mk(svg, "text", { x: (RP.l + RW - RP.r) / 2, y: RH - 4, "text-anchor": "middle", class: "tick" }, `coverage of one draw of ${n} sentinels`);
    mk(svg, "line", { x1: rx(cur().target), y1: RP.t, x2: rx(cur().target), y2: RH - RP.b, stroke: C.V, "stroke-dasharray": "2 3" });
    if (!reps.length) return;
    const nb = 35, cnt = new Array(nb).fill(0);
    reps.forEach(r => cnt[Math.min(nb - 1, Math.max(0, Math.floor((r.cov - C0) / (C1 - C0) * nb)))]++);
    const mx = Math.max(...cnt), bw = (RW - RP.l - RP.r) / nb;
    cnt.forEach((c, k) => { if (!c) return; const h = (RH - RP.t - RP.b) * c / mx, lo = C0 + (C1 - C0) * k / nb;
      mk(svg, "rect", { x: RP.l + k * bw + 0.5, y: RH - RP.b - h, width: bw - 1, height: h, fill: lo + 1e-9 >= cur().target ? C.light : C.redL, stroke: lo + 1e-9 >= cur().target ? C.dark : C.red, "stroke-width": 0.8 }); });
  }

  function readout() {
    const j = M.sent_hours[hk], paper = `The sweep's own draw at this hour: \u0071\u0302 = ${fmt(100 * cur().q[j], 3)}%, coverage ${fmt(cur().coverage[j], 3)}.`;
    let html = "";
    if (draw) {
      const cert = draw.q <= M.tau;
      html += `\u0071\u0302 = ${fmt(100 * draw.q, 3)}% (the ${m}${m % 10 === 1 && m % 100 !== 11 ? "st" : m % 10 === 2 && m % 100 !== 12 ? "nd" : m % 10 === 3 && m % 100 !== 13 ? "rd" : "th"} smallest of ${n} sentinel errors): ${cert ? '<span class="good">certified at \u03c4</span>' : '<span class="bad">not certified at \u03c4</span>'}.<br>` +
        `Coverage: \\(V\\ge L\\) at <b>${fmt(100 * draw.cov, 1)}%</b> of the other ${(N - n).toLocaleString("en-US")} queries ` +
        (draw.cov >= cur().target ? '<span class="good">(meets the target)</span>' : '<span class="bad">(below the target)</span>') + ".<br>";
    }
    if (reps.length) {
      const ok = reps.filter(r => r.cov >= cur().target).length, cert = reps.filter(r => r.q <= M.tau).length;
      html += `${reps.length} draws: <b>${fmt(100 * ok / reps.length, 1)}%</b> meet the target (guarantee: at least 95%); ${fmt(100 * cert / reps.length, 0)}% certified.<br>`;
    }
    $("sent-readout").innerHTML = html + `<span class="muted">${paper}</span>`;
    if (window.renderMathInElement) renderMathInElement($("sent-readout"), { delimiters: [{ left: "\\(", right: "\\)", display: false }] });
  }
  function one() { const ranks = sampleRanks(); return Object.assign({ ranks }, calib(ranks)); }
  function update() { cdf(); repeats(); readout(); }

  async function init() {
    const [meta, buf] = await Promise.all([fetch("data/meta.json").then(r => r.json()), fetch("data/sent_scores.bin").then(r => r.arrayBuffer())]);
    M = meta; N = M.n_bus; m = cur().m;
    const codes = new Uint16Array(buf);
    S = M.sent_hours.map((_, k) => Float64Array.from(codes.subarray(k * N, (k + 1) * N), c => (c === 0 ? 0 : c === 65535 ? Infinity : 10 ** ((c - 1) / 65533 * 10 - 8))));
    const lab = j => {
      const tags = [];
      if (cur().q[j] === Math.max(...cur().q)) tags.push("largest \u0071\u0302");
      if (cur().coverage[j] === Math.min(...cur().coverage)) tags.push("lowest coverage");
      return `rank ${j + 1}` + (tags.length ? ` (${tags.join(", ")})` : "");
    };
    const seg = $("sent-hours"), names = $("sent-n");
    const hourButtons = () => { seg.innerHTML = M.sent_hours.map((j, k) => `<button type="button" data-k="${k}" class="${k === hk ? "on" : ""}">${lab(j)}</button>`).join("");
    seg.querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
      hk = +b.dataset.k; seg.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); draw = one(); reps = []; update();
    })); };
    hourButtons();
    names.querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
      n = +b.dataset.n; m = cur().m; names.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
      $("sent-draw").textContent = `Draw ${n} sentinels`; $("sent-leg-n").textContent = n; hourButtons(); draw = one(); reps = []; update();
    }));
    $("sent-draw").addEventListener("click", () => { draw = one(); update(); });
    $("sent-rep").addEventListener("click", () => { for (let i = 0; i < 200; i++) reps.push(one()); draw = reps[reps.length - 1]; update(); });
    $("sent-clear").addEventListener("click", () => { reps = []; update(); });
    draw = one(); update();
  }
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); init(); } }, { rootMargin: "300px" });
  io.observe(root);
})();
