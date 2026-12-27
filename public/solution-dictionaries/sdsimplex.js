// "Varying normalization": a synthetic instance of the theorem. For a fixed objective c, 1/V(a) = max_r w_r . a over
// the simplex of normalizations a (w_r = ray z_r / c'z_r): convex and piecewise linear. A solve at a stores the active
// plane, and the scan's 1/U is the maximum of the stored planes (a cutting-plane model): exact on the pieces (normal
// cones) that contain a solve, below elsewhere. Solving near an old solve adds nothing; exactness everywhere needs one
// column per piece. Drag to rotate; click the surface to solve there.
(function () {
  "use strict";
  const svg = document.getElementById("simp-svg");
  if (!svg) return;
  const C = { dark: "#1F4E79", light: "#BDD7EE", red: "#C0392B", redL: "#F4D6D2", orange: "#E69F00", V: "#9a9a9a", muted: "#4a4a4a" };
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const mk = (p, tag, at, text) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (text !== undefined) e.textContent = text; p.appendChild(e); return e; };
  const TAU = 1e-3;

  // planes: tangents of g(a) = 2.6 + 1.6 |a - a0|^2 at seven points, written as w_r . a on the simplex (sum a = 1)
  const A0 = [0.36, 0.3, 0.34];
  const PTS = [[0.84, 0.08, 0.08], [0.08, 0.84, 0.08], [0.08, 0.08, 0.84], [0.46, 0.46, 0.08], [0.08, 0.46, 0.46], [0.46, 0.08, 0.46], [0.34, 0.33, 0.33]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const g = a => 2.6 + 1.6 * ((a[0] - A0[0]) ** 2 + (a[1] - A0[1]) ** 2 + (a[2] - A0[2]) ** 2);
  const Wr = PTS.map(p => { const gr = p.map((v, i) => 3.2 * (v - A0[i])), gp = g(p);
    return [0, 1, 2].map(k => gp + dot(gr, [0, 1, 2].map(i => (i === k ? 1 : 0) - p[i]))); });
  const NP = Wr.length;
  const f = a => Math.max(...Wr.map(w => dot(w, a)));
  const act = a => { let b = 0; Wr.forEach((w, r) => { if (dot(w, a) > dot(Wr[b], a) + 1e-12) b = r; }); return b; };

  // piece of plane r among a set S: polygon in barycentric coordinates (clip the simplex by w_r . a >= w_s . a)
  function piece(r, S) {
    let poly = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (const s of S) {
      if (s === r) continue;
      const h = a => dot(Wr[r], a) - dot(Wr[s], a), out = [];
      for (let i = 0; i < poly.length; i++) {
        const P = poly[i], Q = poly[(i + 1) % poly.length], hp = h(P), hq = h(Q);
        if (hp >= 0) out.push(P);
        if ((hp >= 0) !== (hq >= 0)) { const t = hp / (hp - hq); out.push(P.map((v, k) => v + t * (Q[k] - v))); }
      }
      poly = out; if (poly.length < 3) return null;
    }
    return poly;
  }

  // ---------- projection (orthographic): plane coordinates of the simplex, height from 1/V
  const E = [[-0.5, -0.2887], [0.5, -0.2887], [0, 0.5774]];
  const XY = a => [a[0] * E[0][0] + a[1] * E[1][0] + a[2] * E[2][0], a[0] * E[0][1] + a[1] * E[1][1] + a[2] * E[2][1]];
  const FMIN = Math.min(...Wr.flat()), FMAX = Math.max(...[[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(f)), ZS = 0.62 / (FMAX - FMIN);
  const Z = v => 0.12 + (v - FMIN) * ZS;
  let yaw = -0.5, pitch = 0.95;
  const VW = 420, VH = 360, SC = 225, CX = VW / 2; let CY = VH / 2;
  function P3(a, v) { const [X, Y] = XY(a), cy = Math.cos(yaw), sy = Math.sin(yaw), x1 = cy * X - sy * Y, y1 = sy * X + cy * Y;
    return [CX + SC * x1, CY - SC * (Math.cos(pitch) * v + Math.sin(pitch) * y1)]; }

  let solved = [], last = null;
  const stored = () => [...new Set(solved.map(s => s.r))];
  const model = a => { const S = stored(); return S.length ? Math.max(...S.map(r => dot(Wr[r], a))) : -Infinity; };
  const ptsStr = P => P.map(p => p.map(v => v.toFixed(1)).join(",")).join(" ");

  function center() {      // keep the drawing vertically centered for any view
    CY = 0; let lo = Infinity, hi = -Infinity;
    [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]].forEach(a => [0, Z(f(a))].forEach(v => { const y = P3(a, v)[1]; lo = Math.min(lo, y); hi = Math.max(hi, y); }));
    CY = (VH - 6) / 2 - (lo + hi) / 2;
  }
  function render() {
    center();
    svg.innerHTML = "";
    const S = stored();
    // base simplex and corner posts
    const base = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    mk(svg, "polygon", { points: ptsStr(base.map(a => P3(a, 0))), fill: "#f6f6f6", stroke: "#bbb", "stroke-width": 1 });
    base.forEach((a, k) => {
      const p0 = P3(a, 0), p1 = P3(a, Z(f(a)));
      mk(svg, "line", { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: "#ccc", "stroke-dasharray": "2 3" });
      const c0 = P3([1 / 3, 1 / 3, 1 / 3], 0), dx = p0[0] - c0[0], dy = p0[1] - c0[1], dn = Math.hypot(dx, dy) || 1;
      const t = mk(svg, "text", { x: p0[0] + 16 * dx / dn, y: p0[1] + 16 * dy / dn + 6, "text-anchor": "middle", class: "ax" }, "e");
      const sp = document.createElementNS(NS, "tspan"); sp.setAttribute("dy", "0.3em"); sp.setAttribute("font-size", "72%"); sp.textContent = k + 1; t.appendChild(sp);
    });
    // solves projected to the base
    solved.forEach(s => { const p = P3(s.a, 0); mk(svg, "circle", { cx: p[0], cy: p[1], r: 2.4, fill: C.dark, "fill-opacity": 0.5 }); });
    // model (stored planes), drawn below the true surface
    if (S.length) S.forEach(r => { const poly = piece(r, S); if (!poly) return;
      mk(svg, "polygon", { points: ptsStr(poly.map(a => P3(a, Z(dot(Wr[r], a))))), fill: C.orange, "fill-opacity": 0.22, stroke: C.orange, "stroke-width": 1.4, "stroke-linejoin": "round" }); });
    // true surface: one polygon per piece; exact pieces light, the others show the gap
    const all = Wr.map((_, r) => r);
    all.forEach(r => {
      const poly = piece(r, all); if (!poly) return;
      const ok = S.includes(r);
      const el = mk(svg, "polygon", { points: ptsStr(poly.map(a => P3(a, Z(f(a))))), class: "hit", "data-r": r,
        fill: ok ? C.light : C.redL, "fill-opacity": ok ? 0.92 : 0.62, stroke: "#777", "stroke-width": 0.9, "stroke-linejoin": "round" });
      el.addEventListener("click", ev => { if (moved) return; solveAtScreen(ev, r); });
    });
    // stems and dots at solves
    solved.forEach(s => { const p0 = P3(s.a, 0), p1 = P3(s.a, Z(f(s.a)));
      mk(svg, "line", { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: C.dark, "stroke-opacity": 0.5, "stroke-dasharray": "2 2" });
      mk(svg, "circle", { cx: p1[0], cy: p1[1], r: 4.4, fill: C.dark, stroke: "#fff", "stroke-width": 1 }); });
    readout();
  }

  // invert the projection on the plane of piece r: solve for the barycentric point under the cursor
  function solveAtScreen(ev, r) {
    const b = svg.getBoundingClientRect(), sx = (ev.clientX - b.left) / b.width * VW, sy = (ev.clientY - b.top) / b.height * VH;
    // screen is affine in (a1, a2) with a3 = 1 - a1 - a2 on this plane
    const F = (u, v) => P3([u, v, 1 - u - v], Z(dot(Wr[r], [u, v, 1 - u - v])));
    const p0 = F(0, 0), pu = F(1, 0), pv = F(0, 1);
    const m11 = pu[0] - p0[0], m12 = pv[0] - p0[0], m21 = pu[1] - p0[1], m22 = pv[1] - p0[1], det = m11 * m22 - m12 * m21;
    const dx = sx - p0[0], dy = sy - p0[1], u = (m22 * dx - m12 * dy) / det, v = (-m21 * dx + m11 * dy) / det;
    const a = [u, v, 1 - u - v].map(x => Math.max(0, x)), s = a[0] + a[1] + a[2];
    solve(a.map(x => x / s));
  }
  function solve(a) { solved.push({ a, r: act(a) }); last = a; render(); }
  function randomA() { const e = [0, 1, 2].map(() => -Math.log(Math.random())), s = e[0] + e[1] + e[2]; return e.map(x => x / s); }

  // area fraction within tau and worst error on a barycentric grid
  const GRID = []; { const n = 60; for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) GRID.push([i / n, j / n, (n - i - j) / n]); }
  function readout() {
    const S = stored();
    let ok = 0, worst = 0;
    if (S.length) GRID.forEach(a => { const e = f(a) / model(a) - 1; if (e <= TAU) ok++; worst = Math.max(worst, e); });
    const lastTxt = solved.length ? (() => { const s = solved[solved.length - 1], fresh = solved.filter(x => x.r === s.r).length === 1;
      return fresh ? '<span class="good">The last solve found a new piece.</span>' : '<span class="bad">The last solve hit a piece already stored: no new column.</span>'; })() : "";
    $("simp-readout").innerHTML = solved.length
      ? `${solved.length} solve${solved.length > 1 ? "s" : ""}, <b>${S.length}</b> distinct column${S.length > 1 ? "s" : ""} of ${NP} pieces. ` +
        `The scan is exact on <b>${(100 * ok / GRID.length).toFixed(0)}%</b> of normalizations; worst error ${(100 * worst).toFixed(1)}%.<br>${lastTxt}`
      : `No solves yet. Click the surface to solve that normalization.`;
  }

  // ---------- rotation
  let drag = null, moved = false;
  svg.addEventListener("pointerdown", ev => { drag = [ev.clientX, ev.clientY, yaw, pitch]; moved = false; });
  window.addEventListener("pointermove", ev => {
    if (!drag) return;
    const dx = ev.clientX - drag[0], dy = ev.clientY - drag[1];
    if (Math.abs(dx) + Math.abs(dy) > 4) { moved = true; svg.classList.add("dragging"); }
    if (!moved) return;
    yaw = drag[2] + dx * 0.01; pitch = Math.min(1.45, Math.max(0.35, drag[3] + dy * 0.006)); render();
  });
  window.addEventListener("pointerup", () => { drag = null; svg.classList.remove("dragging"); setTimeout(() => { moved = false; }, 0); });
  svg.addEventListener("keydown", ev => {
    const k = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[ev.key];
    if (!k) return; ev.preventDefault(); yaw += k[0]; pitch = Math.min(1.45, Math.max(0.35, pitch + k[1])); render();
  });
  $("simp-rand").addEventListener("click", () => solve(randomA()));
  $("simp-near").addEventListener("click", () => {
    const a0 = last || [1 / 3, 1 / 3, 1 / 3], e = [0, 1, 2].map(() => (Math.random() - 0.5) * 0.08), m = (e[0] + e[1] + e[2]) / 3;
    const a = a0.map((v, k) => Math.max(0.001, v + e[k] - m)), s = a[0] + a[1] + a[2]; solve(a.map(v => v / s));
  });
  $("simp-reset").addEventListener("click", () => { solved = []; last = null; render(); });
  $("simp-view").addEventListener("click", () => { yaw = -0.5; pitch = 0.95; render(); });
  svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
  render();
})();
