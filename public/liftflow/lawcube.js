// "A law on faces": a Gaussian projected onto the cube [0,1]^3, x = clip(m + s g). Coordinates are independent, so the
// active-set law pi and the law on each face are exact. Drag the cube to rotate; click a vertex, edge, facet or bar to
// see the law on that face; resample to see the empirical active-set law move around the exact one.
(function () {
  "use strict";
  const M = [0.6, -0.1, 1.15];                       // as in the paper's figure (plot_stratified_law.py)
  const FREE = 2;                                    // face code per coordinate: 0 (x_j = 0), 1 (x_j = 1), 2 (free)

  // standard normal cdf (Abramowitz-Stegun 7.1.26, error < 1.5e-7)
  function Phi(t) {
    const x = Math.abs(t) / Math.SQRT2, k = 1 / (1 + 0.3275911 * x);
    const e = 1 - k * (0.254829592 + k * (-0.284496736 + k * (1.421413741 + k * (-1.453152027 + k * 1.061405429)))) * Math.exp(-x * x);
    return 0.5 * (1 + (t >= 0 ? e : -e));
  }
  const FACES = [];
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) FACES.push([a, b, c]);
  const key = f => f.join("");
  const dimOf = f => f.filter(v => v === FREE).length;

  function coordProbs(s) {
    return M.map(m => { const lo = Phi(-m / s), hi = 1 - Phi((1 - m) / s); return [lo, hi, 1 - lo - hi]; });
  }
  function exactPi(s) {
    const p = coordProbs(s), out = {};
    FACES.forEach(f => { out[key(f)] = p[0][f[0]] * p[1][f[1]] * p[2][f[2]]; });
    return out;
  }
  // density on (0,1) of coordinate j given that it is free: N(m_j, s^2) truncated to (0,1)
  function truncDens(j, s, t) {
    const m = M[j], Z = Phi((1 - m) / s) - Phi(-m / s);
    return Math.exp(-0.5 * ((t - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI) * Z);
  }
  function rng(seed) {
    let st = seed >>> 0;
    const u = () => { st = (Math.imul(st, 1664525) + 1013904223) >>> 0; return (st + 0.5) / 4294967296; };
    return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  }
  function sample(n, s, seed) {
    const g = rng(seed), X = [];
    for (let i = 0; i < n; i++) {
      const x = M.map(m => Math.min(1, Math.max(0, m + s * g())));
      X.push({ x, f: x.map(v => (v <= 0 ? 0 : v >= 1 ? 1 : FREE)) });
    }
    return X;
  }
  const LC = { M, FACES, key, dimOf, exactPi, truncDens, sample };
  if (typeof module !== "undefined") module.exports = LC;
  if (typeof document === "undefined") return;

  // ---------------- UI ----------------
  const C = { ink: "#1E1B3A", ours: "#D61F69", vtx: "#E26A12", edge: "#1C8FB0", gray: "#7A7490", grayL: "#F0EEF4", line: "#dcd9e4" };
  const DIMC = [C.vtx, C.edge, C.gray, "#cfcadb"];   // by face dimension: vertex, edge, facet, interior
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const cube = $("law-cube"), barsSvg = $("law-bars"), faceSvg = $("law-face");
  if (!cube) return;
  const mk = (parent, tag, at, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (text !== undefined && tag === "text") richText(e, text);
    else if (text !== undefined) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  const SUB = ["\u2081", "\u2082", "\u2083"];
  const xs = j => "x" + SUB[j];
  // the page font has no subscript glyphs: draw x_j as an italic x with a lowered digit
  const SUBRE = /x([\u2081\u2082\u2083])|\u03c0F/g;
  function richText(e, text) {
    let last = 0, m, down = false;
    const add = (t, at) => {
      const sp = document.createElementNS(NS, "tspan"); at = Object.assign({}, at);
      if (down && !at.sub) { at.dy = "-0.3em"; down = false; }
      if (at.sub) { delete at.sub; at.dy = "0.3em"; at["font-size"] = "72%"; down = true; }
      for (const k in at) sp.setAttribute(k, at[k]);
      sp.textContent = t; e.appendChild(sp);
    };
    while ((m = SUBRE.exec(text))) {
      if (m.index > last) add(text.slice(last, m.index));
      if (m[1]) { add("x", { "font-style": "italic" }); add(String(SUB.indexOf(m[1]) + 1), { sub: 1 }); }
      else { add("\u03c0", { "font-style": "italic" }); add("F", { sub: 1 }); }
      last = SUBRE.lastIndex;
    }
    if (last < text.length) add(text.slice(last));
  }
  const html = t => t.replace(/x([\u2081\u2082\u2083])/g, (_, d) => "<i>x</i><sub>" + (SUB.indexOf(d) + 1) + "</sub>");
  function faceName(f) {
    const d = dimOf(f);
    if (d === 3) return "the interior";
    if (d === 0) return "the vertex (" + f.join(", ") + ")";
    const fixed = f.map((v, j) => (v === FREE ? null : xs(j) + " = " + v)).filter(Boolean).join(", ");
    return (d === 1 ? "the edge {" : "the facet {") + fixed + "}";
  }

  let s = 0.45, n = 400, seed = 1, yaw = -0.95, pitch = 0.38, sel = [FREE, 0, 1];
  let X = [], pi = {}, emp = {};

  function resample() {
    X = sample(n, s, seed);
    pi = exactPi(s);
    emp = {};
    FACES.forEach(f => { emp[key(f)] = 0; });
    X.forEach(p => { emp[key(p.f)] += 1 / n; });
  }

  // ---- (a) the cube ----
  const S = 158, CX = 200, CY = 196;
  function proj(p) {
    const v = [p[0] - 0.5, p[1] - 0.5, p[2] - 0.5], ca = Math.cos(yaw), sa = Math.sin(yaw), ce = Math.cos(pitch), se = Math.sin(pitch);
    const x1 = v[0] * ca - v[1] * sa, y1 = v[0] * sa + v[1] * ca, z1 = v[2];
    return [CX + S * x1, CY - S * (z1 * ce + y1 * se), -y1 * ce + z1 * se];   // screen x, y, closeness to the viewer
  }
  const ptsAttr = P => P.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

  function drawCube() {
    cube.innerHTML = "";
    const facets = [];
    for (let k = 0; k < 3; k++) for (const c of [0, 1]) {
      const f = [FREE, FREE, FREE]; f[k] = c;
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(q => { const p = q.slice(); p.splice(k, 0, c); return p; });
      const nrm = [0, 0, 0]; nrm[k] = c ? 1 : -1;
      const front = proj([0.5 + nrm[0], 0.5 + nrm[1], 0.5 + nrm[2]])[2] > proj([0.5, 0.5, 0.5])[2];
      facets.push({ f, P: corners.map(proj), front });
    }
    const facetEl = (fc, front) => {
      const on = same(fc.f, sel);
      mk(cube, "polygon", { points: ptsAttr(fc.P), class: "hit facet" + (on ? " sel" : ""), "data-face": key(fc.f),
        fill: on ? C.ours : C.grayL, "fill-opacity": on ? 0.16 : front ? 0 : 0.45, stroke: "none" });
    };
    facets.filter(fc => !fc.front).forEach(fc => facetEl(fc, false));
    // cube edges, thin
    const edges = [];
    for (let k = 0; k < 3; k++) for (const a of [0, 1]) for (const b of [0, 1]) {
      const f = [a, b]; f.splice(k, 0, FREE);
      const p0 = f.map(v => (v === FREE ? 0 : v)), p1 = f.map(v => (v === FREE ? 1 : v));
      edges.push({ f, A: proj(p0), B: proj(p1) });
    }
    edges.forEach(e => mk(cube, "line", { x1: e.A[0], y1: e.A[1], x2: e.B[0], y2: e.B[1], stroke: C.ink, "stroke-width": 1, "stroke-opacity": 0.75 }));
    // samples, back to front; vertices drawn below as discs
    const Q = X.filter(p => dimOf(p.f) > 0).map(p => ({ p, q: proj(p.x) })).sort((a, b) => a.q[2] - b.q[2]);
    Q.forEach(({ p, q }) => {
      const d = dimOf(p.f), hot = same(p.f, sel);
      if (d === 3) mk(cube, "circle", { cx: q[0].toFixed(1), cy: q[1].toFixed(1), r: 2.6, fill: "none", stroke: hot ? C.ours : C.gray, "stroke-width": hot ? 1.1 : 0.8 });
      else mk(cube, "circle", { cx: q[0].toFixed(1), cy: q[1].toFixed(1), r: d === 2 ? 1.8 : 2.2, fill: hot ? C.ours : DIMC[d] });
    });
    facets.filter(fc => fc.front).forEach(fc => facetEl(fc, true));
    // clickable edges and vertices on top
    edges.forEach(e => {
      const on = same(e.f, sel);
      if (on) mk(cube, "line", { x1: e.A[0], y1: e.A[1], x2: e.B[0], y2: e.B[1], stroke: C.ours, "stroke-width": 3.5, "stroke-linecap": "round" });
      mk(cube, "line", { x1: e.A[0], y1: e.A[1], x2: e.B[0], y2: e.B[1], class: "hit edge", "data-face": key(e.f), stroke: C.ours, "stroke-opacity": 0, "stroke-width": 12 });
    });
    for (const v of FACES.filter(f => dimOf(f) === 0)) {
      const q = proj(v), p = emp[key(v)], on = same(v, sel), r = p > 0 ? Math.max(2.5, 40 * Math.sqrt(p)) : 0;
      if (r) mk(cube, "circle", { cx: q[0], cy: q[1], r, fill: on ? C.ours : C.vtx, "fill-opacity": 0.9 });
      if (on && !r) mk(cube, "circle", { cx: q[0], cy: q[1], r: 6, fill: "none", stroke: C.ours, "stroke-width": 2 });
      mk(cube, "circle", { cx: q[0], cy: q[1], r: Math.max(r, 9), class: "hit vertex", "data-face": key(v), fill: C.ours, "fill-opacity": 0 });
    }
    // axis labels at the far end of each axis edge through the origin
    // axis labels beside the midpoints of the three edges through the origin, pushed away from the cube's center
    const qc = proj([0.5, 0.5, 0.5]);
    [[0.5, 0, 0], [0, 0.5, 0], [0, 0, 0.5]].forEach((p, j) => {
      const q = proj(p), dx = q[0] - qc[0], dy = q[1] - qc[1], L = Math.hypot(dx, dy) || 1;
      mk(cube, "text", { x: q[0] + (26 * dx) / L, y: q[1] + (26 * dy) / L + 6, "text-anchor": "middle", class: "ax" }, xs(j));
    });
  }

  // ---- (b) the active-set law ----
  function drawBars() {
    barsSvg.innerHTML = "";
    const W = 400, H = 170, L = 34, R = 6, T = 10, B = 22;
    const items = FACES.filter(f => pi[key(f)] > 1e-4).sort((a, b) => pi[key(b)] - pi[key(a)]);
    const top = Math.max(...items.map(f => Math.max(pi[key(f)], emp[key(f)]))) * 1.08;
    const yv = v => T + (H - T - B) * (1 - v / top), w = (W - L - R) / items.length;
    [0, 0.1, 0.2, 0.3, 0.4, 0.5].filter(t => t <= top).forEach(t => {
      mk(barsSvg, "line", { x1: L, x2: W - R, y1: yv(t), y2: yv(t), stroke: C.line, "stroke-width": t ? 0.6 : 1 });
      mk(barsSvg, "text", { x: L - 5, y: yv(t) + 4, "text-anchor": "end", class: "tick" }, t.toFixed(1));
    });
    items.forEach((f, i) => {
      const k = key(f), on = same(f, sel), x = L + i * w;
      const g = mk(barsSvg, "g", { class: "hit bar", "data-face": k, tabindex: 0, role: "button",
        "aria-label": faceName(f) + ": exact " + pi[k].toFixed(3) + ", sample " + emp[k].toFixed(3) });
      mk(g, "title", {}, faceName(f) + "\nexact \u03c0 = " + pi[k].toFixed(3) + ", sample " + emp[k].toFixed(3));
      mk(g, "rect", { x, y: T, width: w, height: H - T - B, fill: on ? "#FCE1EC" : "#fff", "fill-opacity": on ? 1 : 0 });
      const col = on ? C.ours : DIMC[dimOf(f)];
      mk(g, "rect", { x: x + 0.15 * w, y: yv(emp[k]), width: 0.7 * w, height: yv(0) - yv(emp[k]), fill: col });
      mk(g, "line", { x1: x + 0.02 * w, x2: x + 0.98 * w, y1: yv(pi[k]), y2: yv(pi[k]), stroke: C.ink, "stroke-width": 2 });
    });
    mk(barsSvg, "text", { x: L, y: H - 6, class: "tick" }, "faces, sorted by exact \u03c0 (" + items.length + " with \u03c0 > 10\u207b\u2074)");
  }

  // ---- (c) the law on the selected face ----
  function axes(g, x0, y0, w, h, ymax, xlab) {
    mk(g, "line", { x1: x0, x2: x0 + w, y1: y0 + h, y2: y0 + h, stroke: C.ink, "stroke-width": 1 });
    mk(g, "line", { x1: x0, x2: x0, y1: y0, y2: y0 + h, stroke: C.ink, "stroke-width": 1 });
    ["0", "1"].forEach((t, i) => mk(g, "text", { x: x0 + i * w, y: y0 + h + 14, "text-anchor": "middle", class: "tick" }, t));
    mk(g, "text", { x: x0 + w / 2, y: y0 + h + 14, "text-anchor": "middle", class: "tick" }, xlab);
    mk(g, "text", { x: x0 - 4, y: y0 + 8, "text-anchor": "end", class: "tick" }, ymax.toFixed(1));
  }
  function hist1d(g, x0, y0, w, h, j, vals) {
    const nb = 12, cnt = new Array(nb).fill(0);
    vals.forEach(v => { cnt[Math.min(nb - 1, Math.floor(v * nb))] += 1; });
    const dens = cnt.map(c => (vals.length ? c * nb / vals.length : 0));
    const grid = Array.from({ length: 81 }, (_, i) => i / 80), ex = grid.map(t => truncDens(j, s, t));
    const ymax = Math.max(...ex, ...dens) * 1.1;
    const Y = v => y0 + h * (1 - v / ymax);
    dens.forEach((d, b) => mk(g, "rect", { x: x0 + (b * w) / nb + 0.5, y: Y(d), width: w / nb - 1, height: y0 + h - Y(d), fill: C.ours, "fill-opacity": 0.28 }));
    mk(g, "polyline", { points: grid.map((t, i) => (x0 + t * w).toFixed(1) + "," + Y(ex[i]).toFixed(1)).join(" "), fill: "none", stroke: C.ours, "stroke-width": 2 });
    axes(g, x0, y0, w, h, ymax, "position " + xs(j));
  }
  function drawFace() {
    faceSvg.innerHTML = "";
    const k = key(sel), d = dimOf(sel), on = X.filter(p => same(p.f, sel));
    $("law-title").innerHTML = "Law on <b>" + html(faceName(sel)) + "</b>";
    $("law-pi").innerHTML = "<i>\u03c0</i><sub>F</sub> = " + pi[k].toFixed(3) + " exact, " + emp[k].toFixed(3) + " in the sample (" + on.length + " of " + n + ")";
    const free = [0, 1, 2].filter(j => sel[j] === FREE);
    const note = (t) => mk(faceSvg, "text", { x: 200, y: 160, "text-anchor": "middle", class: "tick" }, t);
    if (d === 0) {
      const W = 300, x0 = 50, y0 = 26, h = 100, top = Math.max(pi[k], emp[k], 0.05) * 1.15;
      [["exact", pi[k], C.ink], ["sample", emp[k], C.vtx]].forEach(([lab, v, col], i) => {
        mk(faceSvg, "rect", { x: x0 + 70 + i * 120, y: y0 + h * (1 - v / top), width: 60, height: (h * v) / top, fill: col, "fill-opacity": i ? 0.85 : 0.25, stroke: col });
        mk(faceSvg, "text", { x: x0 + 100 + i * 120, y: y0 + h + 16, "text-anchor": "middle", class: "tick" }, lab + " " + v.toFixed(3));
      });
      mk(faceSvg, "line", { x1: x0, x2: x0 + W, y1: y0 + h, y2: y0 + h, stroke: C.ink });
      note("a vertex carries a point mass: its law is just \u03c0F");
    } else if (d === 1) {
      hist1d(faceSvg, 46, 12, 330, 118, free[0], on.map(p => p.x[free[0]]));
      note("histogram of the samples on this edge; curve: exact density");
    } else if (d === 2) {
      const [i, j] = free, x0 = 40, y0 = 8, a = 124, nb = 16;
      const dens = [];
      let mx = 0;
      for (let u = 0; u < nb; u++) for (let v = 0; v < nb; v++) { const z = truncDens(i, s, (u + 0.5) / nb) * truncDens(j, s, (v + 0.5) / nb); dens.push([u, v, z]); mx = Math.max(mx, z); }
      dens.forEach(([u, v, z]) => mk(faceSvg, "rect", { x: x0 + (u * a) / nb, y: y0 + a - ((v + 1) * a) / nb, width: a / nb + 0.3, height: a / nb + 0.3, fill: C.ours, "fill-opacity": (0.5 * z) / mx }));
      mk(faceSvg, "rect", { x: x0, y: y0, width: a, height: a, fill: "none", stroke: C.ink });
      on.forEach(p => mk(faceSvg, "circle", { cx: x0 + p.x[i] * a, cy: y0 + a - p.x[j] * a, r: 1.8, fill: C.ink }));
      mk(faceSvg, "text", { x: x0 + a / 2, y: y0 + a + 15, "text-anchor": "middle", class: "tick" }, xs(i));
      mk(faceSvg, "text", { x: x0 - 8, y: y0 + a / 2, "text-anchor": "end", class: "tick" }, xs(j));
      const g = mk(faceSvg, "g", {});
      hist1d(g, 236, 12, 150, 100, i, on.map(p => p.x[i]));
      note("left: samples on the facet over the exact density; right: marginal of " + xs(i));
    } else {
      [0, 1, 2].forEach(j => hist1d(faceSvg, 26 + j * 128, 14, 104, 106, j, on.map(p => p.x[j])));
      note("interior: the three coordinates are independent, so these marginals determine the law");
    }
  }

  function render() { drawCube(); drawBars(); drawFace(); }
  function update() {
    s = +$("law-s").value; n = +$("law-n").value;
    $("law-s-v").textContent = s.toFixed(2); $("law-n-v").textContent = n;
    resample();
    const tv = 0.5 * FACES.reduce((a, f) => a + Math.abs(pi[key(f)] - emp[key(f)]), 0);
    const byDim = P => [3, 2, 1, 0].map(dm => FACES.reduce((a, f) => a + (dimOf(f) === dm ? P[key(f)] : 0), 0));
    const ex = byDim(pi);
    $("law-readout").innerHTML = "Sampling error of the active-set law: TV(\u03c0\u0302, \u03c0) = <b>" + tv.toFixed(3) + "</b><br>" +
      "Exact mass: interior " + ex[0].toFixed(2) + ", facets " + ex[1].toFixed(2) + ", edges " + ex[2].toFixed(2) + ", vertices " + ex[3].toFixed(2);
    render();
  }

  // selection: click (not drag) on a facet, edge, vertex or bar
  function pick(t) {
    const h = t && t.closest && t.closest("[data-face]");
    if (!h) return;
    sel = h.getAttribute("data-face").split("").map(Number);
    render();
  }
  barsSvg.addEventListener("click", e => pick(e.target));
  barsSvg.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(e.target); } });
  let drag = null;
  cube.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, moved: false, t: e.target }; });
  window.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    yaw -= dx * 0.01; pitch = Math.max(-1.45, Math.min(1.45, pitch + dy * 0.01));
    drag.x = e.clientX; drag.y = e.clientY;
    cube.classList.add("dragging");
    drawCube();
  });
  window.addEventListener("pointerup", () => {
    if (drag && !drag.moved) pick(drag.t);
    drag = null; cube.classList.remove("dragging");
  });
  cube.addEventListener("keydown", e => {
    const step = 0.12, m = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!m) return;
    e.preventDefault(); yaw += m[0]; pitch = Math.max(-1.45, Math.min(1.45, pitch + m[1])); drawCube();
  });
  ["law-s", "law-n"].forEach(id => $(id).addEventListener("input", update));
  $("law-resample").addEventListener("click", () => { seed += 1; update(); });
  $("law-reset").addEventListener("click", () => { yaw = -0.95; pitch = 0.38; drawCube(); });
  update();
})();
