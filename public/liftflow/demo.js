// LiftFlow toy: data on the faces of a pentagon, lifted along normal cones, a "flow" with error sigma, then projection.
// The flow is modeled as in Proposition 3.4 of the paper: a training point plus Gaussian error, in standardized coordinates.
(function () {
  "use strict";
  const V = [[0, 0], [2, 0], [2.6, 1.3], [1.2, 2.2], [-0.4, 1.2]]; // counter-clockwise
  const NV = V.length;
  const EDGE = V.map((a, i) => { const b = V[(i + 1) % NV], d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(d[0], d[1]); return { a, b, d, L2: L * L, n: [d[1] / L, -d[0] / L] }; });

  // faces: 0 = interior, 1..5 = edge i (V_i -> V_{i+1}), 6..10 = vertex i
  const NF = 1 + 2 * NV;
  const faceDim = f => (f === 0 ? 2 : f <= NV ? 1 : 0);

  function project(p) {
    let inside = true;
    for (const e of EDGE) if (e.n[0] * (p[0] - e.a[0]) + e.n[1] * (p[1] - e.a[1]) > 0) { inside = false; break; }
    if (inside) return { x: [p[0], p[1]], f: 0 };
    let best = null;
    EDGE.forEach((e, i) => {
      let t = ((p[0] - e.a[0]) * e.d[0] + (p[1] - e.a[1]) * e.d[1]) / e.L2;
      let f;
      if (t <= 0) { t = 0; f = 1 + NV + i; } else if (t >= 1) { t = 1; f = 1 + NV + ((i + 1) % NV); } else f = 1 + i;
      const q = [e.a[0] + t * e.d[0], e.a[1] + t * e.d[1]], dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
      if (!best || dd < best.dd - 1e-15) best = { x: q, f, dd };
    });
    return { x: best.x, f: best.f };
  }

  function rng(seed) {
    let s = seed >>> 0;
    const u = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s + 0.5) / 4294967296; };
    const g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
    return { u, g };
  }

  // hidden "costs" c: a mixture; data x = Proj_P(c) solves min ||x - c||^2 over P (a QP), so c - x is a normal-cone vector
  const MIX = [{ w: 0.45, m: [3.0, 1.15], s: 0.5 }, { w: 0.35, m: [1.0, -0.6], s: 0.45 }, { w: 0.20, m: [1.1, 1.0], s: 0.4 }];
  function makeData(n, seed) {
    const R = rng(seed), out = [];
    for (let k = 0; k < n; k++) {
      let r = R.u(), j = 0; while (j < MIX.length - 1 && r > MIX[j].w) { r -= MIX[j].w; j++; }
      const c = [MIX[j].m[0] + MIX[j].s * R.g(), MIX[j].m[1] + MIX[j].s * R.g()], pr = project(c);
      out.push({ c, x: pr.x, f: pr.f });
    }
    return out;
  }

  function lawOf(faces) { const p = new Array(NF).fill(0); faces.forEach(f => { p[f] += 1; }); return p.map(v => v / faces.length); }

  // sample the "flow": a lifted training point plus sigma * (standardized) Gaussian error, then project
  function simulate(data, eta, sigma, M, seed) {
    const Z = data.map(d => [d.x[0] + eta * (d.c[0] - d.x[0]), d.x[1] + eta * (d.c[1] - d.x[1])]);
    const mean = [0, 1].map(k => Z.reduce((a, z) => a + z[k], 0) / Z.length);
    const sd = [0, 1].map(k => Math.sqrt(Z.reduce((a, z) => a + (z[k] - mean[k]) ** 2, 0) / Z.length));
    const R = rng(seed), S = [];
    let wrong = 0, se = 0;
    for (let k = 0; k < M; k++) {
      const j = Math.floor(R.u() * data.length);
      const zh = [Z[j][0] + sigma * sd[0] * R.g(), Z[j][1] + sigma * sd[1] * R.g()], pr = project(zh);
      if (pr.f !== data[j].f) wrong++;
      se += (pr.x[0] - data[j].x[0]) ** 2 + (pr.x[1] - data[j].x[1]) ** 2;
      S.push({ z: zh, x: pr.x, f: pr.f, src: j });
    }
    const pi = lawOf(data.map(d => d.f)), pih = lawOf(S.map(s => s.f));
    const tv = 0.5 * pi.reduce((a, v, i) => a + Math.abs(v - pih[i]), 0);
    const byDim = p => [2, 1, 0].map(dm => p.reduce((a, v, f) => a + (faceDim(f) === dm ? v : 0), 0));
    return { Z, S, tv, wrong: wrong / M, transport: Math.sqrt(se / M), dimData: byDim(pi), dimModel: byDim(pih) };
  }

  const LF = { V, EDGE, NF, faceDim, project, makeData, simulate };
  if (typeof module !== "undefined") module.exports = LF;
  if (typeof window !== "undefined") window.LiftFlowToy = LF;
  if (typeof document === "undefined") return;

  // ---------------- UI ----------------
  const C = { ink: "#1E1B3A", ours: "#D61F69", oursL: "#FCE1EC", vtx: "#E26A12", vtxL: "#FDE7D2", edge: "#1C8FB0", edgeL: "#D7EFF5", bad: "#6B2FA0", gray: "#7A7490", grayL: "#F0EEF4" };
  const svg = document.getElementById("demo-svg"), NS = "http://www.w3.org/2000/svg";
  const X0 = -1.7, X1 = 3.9, Y0 = -1.65, Y1 = 3.45, W = 400, SC = W / (X1 - X0), H = (Y1 - Y0) * SC;
  svg.setAttribute("viewBox", `0 0 ${W} ${H.toFixed(0)}`);
  const px = x => (x - X0) * SC, py = y => (Y1 - y) * SC;
  const el = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); svg.appendChild(e); return e; };
  const poly = (pts, at) => el("polygon", Object.assign({ points: pts.map(p => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join(" ") }, at));

  const DATA = makeData(1500, 11);
  let seed = 5, view = "samples";
  const $ = id => document.getElementById(id);

  function drawCells() {
    const L = 12;
    EDGE.forEach(e => poly([e.a, e.b, [e.b[0] + L * e.n[0], e.b[1] + L * e.n[1]], [e.a[0] + L * e.n[0], e.a[1] + L * e.n[1]]], { fill: C.edgeL }));
    V.forEach((v, i) => {
      const n1 = EDGE[(i + NV - 1) % NV].n, n2 = EDGE[i].n;
      poly([v, [v[0] + L * n1[0], v[1] + L * n1[1]], [v[0] + L * (n1[0] + n2[0]), v[1] + L * (n1[1] + n2[1])], [v[0] + L * n2[0], v[1] + L * n2[1]]], { fill: C.vtxL });
      [n1, n2].forEach(n => el("line", { x1: px(v[0]), y1: py(v[1]), x2: px(v[0] + L * n[0]), y2: py(v[1] + L * n[1]), stroke: C.gray, "stroke-width": 0.6, "stroke-dasharray": "2 3" }));
    });
    poly(V, { fill: C.grayL, stroke: C.ink, "stroke-width": 1.8, "stroke-linejoin": "round" });
  }

  function bars(r) {
    const lab = ["interior", "edges", "vertices"], col = [C.gray, C.edge, C.vtx];
    $("bars").innerHTML = lab.map((l, k) =>
      `<div class="bar-row"><span class="bar-lab" style="color:${col[k]}">${l}</span>` +
      `<span class="bar-track"><span class="bar data" style="width:${(100 * r.dimData[k]).toFixed(1)}%"></span></span>` +
      `<span class="bar-track"><span class="bar model" style="width:${(100 * r.dimModel[k]).toFixed(1)}%"></span></span>` +
      `<span class="bar-num">${(100 * r.dimData[k]).toFixed(0)}% / ${(100 * r.dimModel[k]).toFixed(0)}%</span></div>`).join("");
  }

  function update() {
    const eta = +$("eta").value, sigma = +$("sig").value;
    $("eta-v").textContent = eta.toFixed(2) + (eta === 0 ? " (FM + project)" : "");
    $("sig-v").textContent = sigma.toFixed(2);
    const r = simulate(DATA, eta, sigma, 4000, seed);
    svg.innerHTML = "";
    drawCells();
    if (view === "data") {
      DATA.slice(0, 260).forEach((d, j) => {
        const z = r.Z[j];
        if (eta > 0 && d.f !== 0) el("line", { x1: px(d.x[0]), y1: py(d.x[1]), x2: px(z[0]), y2: py(z[1]), stroke: C.ours, "stroke-opacity": 0.45, "stroke-width": 0.8 });
      });
      DATA.slice(0, 260).forEach((d, j) => {
        const z = r.Z[j];
        if (eta > 0 && d.f !== 0) el("circle", { cx: px(z[0]), cy: py(z[1]), r: 2.2, fill: C.ours });
        el("circle", { cx: px(d.x[0]), cy: py(d.x[1]), r: 2.3, fill: C.ink });
      });
    } else {
      const sub = r.S.slice(0, 600);
      if (view === "lifted") sub.slice(0, 260).forEach(s => {
        el("line", { x1: px(s.z[0]), y1: py(s.z[1]), x2: px(s.x[0]), y2: py(s.x[1]), stroke: C.gray, "stroke-opacity": 0.5, "stroke-width": 0.7 });
        el("circle", { cx: px(s.z[0]), cy: py(s.z[1]), r: 2.2, fill: "none", stroke: C.ours, "stroke-width": 0.9 });
      });
      sub.forEach(s => {
        if (s.f === DATA[s.src].f) el("circle", { cx: px(s.x[0]), cy: py(s.x[1]), r: 2.1, fill: C.ours });
        else el("circle", { cx: px(s.x[0]), cy: py(s.x[1]), r: 3.1, fill: "none", stroke: C.bad, "stroke-width": 1.4 });
      });
    }
    const cls = (v, t) => (v <= t ? "good" : "bad");
    $("readout").innerHTML =
      `<div>Active-set error \u2009TV(\u03c0,\u2009\u03c0\u0302)\u2009 = <span class="${cls(r.tv, 0.08)}">${r.tv.toFixed(2)}</span></div>` +
      `<div>Samples on a different face than their training point: <span class="${cls(r.wrong, 0.1)}">${(100 * r.wrong).toFixed(0)}%</span></div>` +
      `<div>Transport error (coupled RMS distance): <span class="good">${r.transport.toFixed(3)}</span></div>`;
    bars(r);
  }

  ["eta", "sig"].forEach(id => $(id).addEventListener("input", update));
  document.querySelectorAll("#demo .seg button").forEach(btn => btn.addEventListener("click", () => {
    document.querySelectorAll("#demo .seg button").forEach(x => x.classList.toggle("on", x === btn)); view = btn.dataset.view; update(); }));
  $("eta0").addEventListener("click", () => { $("eta").value = 0; update(); });
  $("resample").addEventListener("click", () => { seed += 1; update(); });
  update();
})();
