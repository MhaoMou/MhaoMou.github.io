// Why constrained samplers miss faces: one toy flow, four ways to land. Data and projection come from demo.js
// (window.LiftFlowToy): QP solutions on a pentagon. Every panel uses the same training points, source draws and
// Gaussian model error sigma (as in demo.js, relative to the spread of the training targets).
//   Interior map:   the flow lives in the image of a gauge map g(v) = c + v / (1 + gamma(v)) of the open pentagon;
//                   boundary data are first shrunk toward c by 1e-3 (g^{-1} is infinite on the boundary).
//   Guard:          the flow's straight path is stopped at the first constraint it crosses.
//   FM + project:   flow on the data (eta = 0), projected at the end.
//   LiftFlow:       flow on the KKT-lifted points z = x + (c_hidden - x) (eta = 1), projected at the end.
// A sample is on a face when a constraint holds with equality (slack <= 1e-9); faces are interior, edges, vertices.
(function () {
  "use strict";
  const root = document.getElementById("fail-demo");
  if (!root || !window.LiftFlowToy) return;
  const LF = window.LiftFlowToy, V = LF.V, EDGE = LF.EDGE, NV = V.length;
  const C = { ink: "#1E1B3A", ours: "#D61F69", vtx: "#E26A12", vtxL: "#FDE7D2", edge: "#1C8FB0", edgeL: "#D7EFF5", bad: "#6B2FA0", gray: "#7A7490", grayL: "#F0EEF4", line: "#dcd9e4" };
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const mk = (parent, tag, at, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (text !== undefined) e.textContent = text;
    parent.appendChild(e);
    return e;
  };

  // ---- geometry ----
  const CEN = [0, 1].map(k => V.reduce((a, v) => a + v[k], 0) / NV);
  const H = EDGE.map(e => e.n[0] * (e.a[0] - CEN[0]) + e.n[1] * (e.a[1] - CEN[1]));   // distance from CEN to edge i
  const gam = v => Math.max(...EDGE.map((e, i) => (e.n[0] * v[0] + e.n[1] * v[1]) / H[i]));
  const gmap = u => { const s = 1 + Math.max(0, gam(u)); return [CEN[0] + u[0] / s, CEN[1] + u[1] / s]; };
  const ginv = x => { const v = [x[0] - CEN[0], x[1] - CEN[1]], s = 1 - gam(v); return [v[0] / s, v[1] / s]; };
  const faceOf = x => {           // exact active set of a point of P (slack <= 1e-9)
    const act = EDGE.map((e, i) => (H[i] - (e.n[0] * (x[0] - CEN[0]) + e.n[1] * (x[1] - CEN[1]))) <= 1e-9 ? i : -1).filter(i => i >= 0);
    if (!act.length) return 0;
    if (act.length === 1) return 1 + act[0];
    const [i, j] = act;          // two adjacent edges meet at the vertex shared by them
    return 1 + NV + ((j === (i + 1) % NV) ? j : i);
  };
  const dim = f => LF.faceDim(f);
  const lerp = (a, b, t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  function shoot(p0, p1) {        // first crossing of segment p0 -> p1 (p0 inside) with an edge, as a fraction of the path
    let best = 1, f = 0;
    EDGE.forEach((e, i) => {
      const s0 = e.n[0] * (p0[0] - CEN[0]) + e.n[1] * (p0[1] - CEN[1]), ds = e.n[0] * (p1[0] - p0[0]) + e.n[1] * (p1[1] - p0[1]);
      if (ds > 0) { const t = (H[i] - s0) / ds; if (t < best) { best = t; f = 1 + i; } }
    });
    return { t: best, f };
  }
  function rng(seed) {
    let s = seed >>> 0;
    const u = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s + 0.5) / 4294967296; };
    return { u, g: () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()) };
  }
  const sdOf = P => [0, 1].map(k => { const m = P.reduce((a, p) => a + p[k], 0) / P.length; return Math.sqrt(P.reduce((a, p) => a + (p[k] - m) ** 2, 0) / P.length); });
  const madOf = P => [0, 1].map(k => { const v = P.map(p => p[k]).sort((a, b) => a - b), m = v[v.length >> 1]; const d = v.map(x => Math.abs(x - m)).sort((a, b) => a - b); return 1.4826 * d[d.length >> 1]; });

  const DATA = LF.makeData(1500, 11);
  const X = DATA.map(d => d.x), Zl = DATA.map(d => d.c);                       // eta = 1: lifted point = hidden c
  const U = DATA.map(d => ginv(lerp(CEN, d.x, 1 - 1e-3)));
  const SD_X = sdOf(X), SD_Z = sdOf(Zl), SD_U = madOf(U);                        // robust scale: U is unbounded near the boundary
  const dimData = [2, 1, 0].map(dm => DATA.filter(d => dim(d.f) === dm).length / DATA.length);
  const N = 360, NB = 4000;                                                      // drawn particles, samples for the bars

  const METHODS = [
    { key: "interior", label: "Interior map (mirror, gauge)", note: "never reaches the boundary" },
    { key: "guard", label: "Ray-shooting guard", note: "stops at the first constraint" },
    { key: "project", label: "FM + project", note: "lands on faces, often the wrong ones" },
    { key: "lift", label: "LiftFlow", note: "lift, flow, project", ours: true }];

  // one draw: training point j, source z0 (inside P), and per-method path endpoints and landing point
  function draw(sigma, seed, n) {
    const R = rng(seed), out = [];
    for (let k = 0; k < n; k++) {
      const j = Math.floor(R.u() * DATA.length), d = DATA[j];
      let z0 = [CEN[0] + SD_X[0] * R.g(), CEN[1] + SD_X[1] * R.g()];
      const g0 = gam([z0[0] - CEN[0], z0[1] - CEN[1]]);
      if (g0 > 0.95) z0 = lerp(CEN, z0, 0.95 / g0);                             // the source starts inside P
      const e = [R.g(), R.g()];
      const zp = [d.x[0] + sigma * SD_X[0] * e[0], d.x[1] + sigma * SD_X[1] * e[1]];
      const zl = [Zl[j][0] + sigma * SD_Z[0] * e[0], Zl[j][1] + sigma * SD_Z[1] * e[1]];
      const uh = [U[j][0] + sigma * SD_U[0] * e[0], U[j][1] + sigma * SD_U[1] * e[1]], u0 = ginv(z0);
      const pp = LF.project(zp), pl = LF.project(zl), sh = shoot(z0, zp), xi = gmap(uh);
      out.push({ f: d.f, z0, u0, uh, zp, zl,
        interior: { x: xi, f: faceOf(xi) },
        guard: { x: lerp(z0, zp, sh.t), f: sh.t < 1 ? sh.f : faceOf(zp), stop: sh.t },
        project: { x: pp.x, f: pp.f }, lift: { x: pl.x, f: pl.f } });
    }
    return out;
  }
  // position of particle s under method m at animation time tau in [0, 1 + SNAP]
  const SNAP = 0.3;
  function pos(s, m, tau) {
    const t = Math.min(tau, 1);
    if (m === "interior") return gmap(lerp(s.u0, s.uh, t));
    if (m === "guard") return lerp(s.z0, s.zp, Math.min(t, s.guard.stop));
    const end = m === "project" ? s.zp : s.zl;
    if (tau <= 1) return lerp(s.z0, end, t);
    return lerp(end, s[m].x, Math.min(1, (tau - 1) / SNAP));
  }

  // ---- drawing ----
  const X0 = -1.7, X1 = 3.9, Y0 = -1.65, Y1 = 3.45, W = 300, SC = W / (X1 - X0), HH = (Y1 - Y0) * SC;
  const px = x => (x - X0) * SC, py = y => (Y1 - y) * SC;
  let panels = [], S = [], stats = null, tau = 0, playing = false, last = 0, seed = 7;

  function cells(svg) {
    const L = 12, poly = (pts, at) => mk(svg, "polygon", Object.assign({ points: pts.map(p => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join(" ") }, at));
    EDGE.forEach(e => poly([e.a, e.b, [e.b[0] + L * e.n[0], e.b[1] + L * e.n[1]], [e.a[0] + L * e.n[0], e.a[1] + L * e.n[1]]], { fill: C.edgeL }));
    V.forEach((v, i) => {
      const n1 = EDGE[(i + NV - 1) % NV].n, n2 = EDGE[i].n;
      poly([v, [v[0] + L * n1[0], v[1] + L * n1[1]], [v[0] + L * (n1[0] + n2[0]), v[1] + L * (n1[1] + n2[1])], [v[0] + L * n2[0], v[1] + L * n2[1]]], { fill: C.vtxL });
    });
    poly(V, { fill: C.grayL, stroke: C.ink, "stroke-width": 1.6, "stroke-linejoin": "round" });
  }
  function build() {
    const grid = $("fail-grid");
    grid.innerHTML = "";
    panels = METHODS.map(m => {
      const div = document.createElement("div");
      div.className = "race-panel" + (m.ours ? " ours" : "");
      div.innerHTML = `<div class="race-title">${m.label}</div>`;
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", `0 0 ${W} ${HH.toFixed(0)}`);
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", `${m.label}: samples moving along the flow and where they land on the pentagon`);
      div.appendChild(svg);
      cells(svg);
      const dots = S.map(() => mk(svg, "circle", { r: 1.9, fill: C.ink, "fill-opacity": 0.5 }));
      const stat = document.createElement("div");
      stat.className = "race-stat";
      div.appendChild(stat);
      const bars = document.createElementNS(NS, "svg");
      bars.setAttribute("viewBox", `0 0 ${W} 74`);
      bars.setAttribute("aria-label", `${m.label}: share of samples in the interior, on edges and on vertices; ticks: data`);
      div.appendChild(bars);
      grid.appendChild(div);
      return { m, svg, dots, stat, bars };
    });
  }
  function drawBars(pn) {
    const b = pn.bars, st = stats[pn.m.key], lab = ["interior", "edges", "vertices"], col = [C.gray, C.edge, C.vtx];
    b.innerHTML = "";
    const x0 = 66, x1 = W - 70;
    lab.forEach((l, k) => {
      const y = 6 + 22 * k;
      mk(b, "text", { x: 0, y: y + 11, class: "race-tick", style: `fill:${col[k]}` }, l);
      mk(b, "rect", { x: x0, y, width: x1 - x0, height: 13, rx: 3, fill: C.grayL });
      mk(b, "rect", { x: x0, y, width: (x1 - x0) * st.dim[k], height: 13, rx: 3, fill: C.ours });
      const xd = x0 + (x1 - x0) * dimData[k];
      mk(b, "line", { x1: xd, x2: xd, y1: y - 2, y2: y + 15, stroke: C.ink, "stroke-width": 2 });
      mk(b, "text", { x: W, y: y + 11, "text-anchor": "end", class: "race-tick" }, `${(100 * st.dim[k]).toFixed(0)}% (${(100 * dimData[k]).toFixed(0)}%)`);
    });
  }
  function render() {
    const done = tau >= 1 + SNAP - 1e-9;
    panels.forEach(pn => {
      const key = pn.m.key;
      S.forEach((s, k) => {
        const p = pos(s, key, tau), d = pn.dots[k];
        d.setAttribute("cx", px(p[0]).toFixed(1));
        d.setAttribute("cy", py(p[1]).toFixed(1));
        const landed = done || (key === "guard" && tau >= s.guard.stop) || (key === "interior" && tau >= 1);
        if (!landed) { d.setAttribute("r", 1.9); d.setAttribute("fill", C.ink); d.setAttribute("fill-opacity", 0.45); d.setAttribute("stroke", "none"); }
        else if (s[key].f === s.f) { d.setAttribute("r", 2.1); d.setAttribute("fill", C.ours); d.setAttribute("fill-opacity", 1); d.setAttribute("stroke", "none"); }
        else { d.setAttribute("r", 3); d.setAttribute("fill", "none"); d.setAttribute("stroke", C.bad); d.setAttribute("stroke-width", 1.3); }
      });
      const st = stats[key], cls = (v, good) => (good ? "race-done" : "race-fail");
      pn.stat.innerHTML = done
        ? `on a face <b class="${cls(0, st.onFace > 0.5)}">${(100 * st.onFace).toFixed(0)}%</b> (data ${(100 * stats.dataOnFace).toFixed(0)}%) &middot; on its training point's face <b class="${cls(0, st.same > 0.9)}">${(100 * st.same).toFixed(0)}%</b>`
        : `${pn.m.note}&hellip;`;
    });
    $("fail-time").textContent = "t = " + Math.min(1, tau).toFixed(2) + (tau > 1 ? " \u00b7 project" : "");
    $("fail-t").value = Math.round(tau * 100);
  }
  function resample() {
    const sigma = +$("fail-sig").value;
    $("fail-sig-v").textContent = sigma.toFixed(2);
    S = draw(sigma, seed, N);
    const B = draw(sigma, seed + 1000, NB);
    stats = { dataOnFace: 1 - dimData[0] };
    METHODS.forEach(m => {
      const f = B.map(s => s[m.key].f);
      stats[m.key] = { dim: [2, 1, 0].map(dm => f.filter(x => dim(x) === dm).length / NB), onFace: f.filter(x => x !== 0).length / NB,
        same: B.filter(s => s[m.key].f === s.f).length / NB };
    });
    build();
    panels.forEach(drawBars);
    render();
  }

  // ---- playback ----
  const DUR = 2.6;                                                               // seconds for flow time 0 -> 1
  function frame(ts) {
    if (!playing) return;
    if (last) tau = Math.min(1 + SNAP, tau + (ts - last) / 1000 / DUR);
    last = ts;
    render();
    if (tau >= 1 + SNAP) { setPlaying(false); return; }
    requestAnimationFrame(frame);
  }
  function setPlaying(on) {
    if (on && tau >= 1 + SNAP) tau = 0;
    playing = on; last = 0;
    $("fail-play").innerHTML = on ? '<i class="fa-solid fa-pause" aria-hidden="true"></i> Pause' : '<i class="fa-solid fa-play" aria-hidden="true"></i> Play';
    if (on) requestAnimationFrame(frame);
  }
  $("fail-play").addEventListener("click", () => setPlaying(!playing));
  $("fail-t").addEventListener("input", e => { setPlaying(false); tau = +e.target.value / 100; render(); });
  $("fail-sig").addEventListener("input", () => { setPlaying(false); resample(); });
  $("fail-resample").addEventListener("click", () => { setPlaying(false); seed += 1; tau = 0; resample(); setPlaying(true); });
  $("fail-t").max = Math.round((1 + SNAP) * 100);
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  tau = reduce ? 1 + SNAP : 0;
  resample();
  if (!reduce && "IntersectionObserver" in window) {
    let started = false;
    new IntersectionObserver((es, obs) => { if (!started && es[0].isIntersecting) { started = true; setPlaying(true); obs.disconnect(); } }, { threshold: 0.4 }).observe($("fail-grid"));
  } else tau = 1 + SNAP, render();
})();
