// Multi-robot navigation behind a safety filter: ground-truth episodes exported from liftflow.benchmarks.robots.episode
// (positions p, nominal velocities z, executed velocities x = Proj_P(p)(z), and the binding constraints at each step).
// Constraint rows of P(p) for n = 2N coordinates: [0, n) u_k <= vmax, [n, 2n) -u_k <= vmax, [2n, 3n) upper walls,
// [3n, 4n) lower walls, then one row per pair (i, j): robots i and j keep at least the safety distance.
(function () {
  "use strict";
  const root = document.getElementById("robots-demo");
  if (!root) return;
  const C = { ink: "#1E1B3A", pair: "#D61F69", wall: "#E26A12", speed: "#1C8FB0", gray: "#7A7490", grayL: "#F0EEF4", line: "#dcd9e4" };
  const GROUPS = [["pair", "pairs keep their distance", C.pair], ["wall", "a robot at a wall", C.wall], ["speed", "a robot at its speed limit", C.speed]];
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const arena = $("rb-arena"), raster = $("rb-raster");
  const mk = (parent, tag, at, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (text !== undefined) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  const EPISODES = { n8_circle: "robots/ep_n8_circle.json", n8_random: "robots/ep_n8_random.json", n16_coupled: "robots/ep_n16_coupled.json" };
  const cache = {};
  let E = null, t = 0, playing = false, last = 0, acc = 0;

  // ---- what a constraint row means ----
  function rowInfo(r) {
    const n = 2 * E.n_robots, axis = ["x", "y"];
    if (r < 2 * n) { const k = r % n; return { g: "speed", robot: k >> 1, label: `robot ${(k >> 1) + 1} at its speed limit (${axis[k & 1]})` }; }
    if (r < 4 * n) {
      const k = r % n, up = r < 3 * n, side = (k & 1) ? (up ? "top" : "bottom") : (up ? "right" : "left");
      return { g: "wall", robot: k >> 1, side, label: `robot ${(k >> 1) + 1} at the ${side} wall` };
    }
    const [i, j] = E.pairs[r - 4 * n];
    return { g: "pair", i, j, label: `robots ${i + 1} and ${j + 1} at the safety distance` };
  }

  // ---- prepare an episode: rows that ever bind, distinct active sets so far ----
  function prepare(D) {
    D.T = D.p.length;
    const seen = new Set(), rows = new Set();
    D.distinct = D.active.map(a => { seen.add(a.join(",")); a.forEach(r => rows.add(r)); return seen.size; });
    D.atGoal = D.p.map(P => P.filter((q, i) => Math.hypot(q[0] - D.goals[i][0], q[1] - D.goals[i][1]) < 0.05).length);
    E = D;
    const order = { pair: 0, wall: 1, speed: 2 };
    D.rows = [...rows].map(r => Object.assign({ r }, rowInfo(r))).sort((a, b) => order[a.g] - order[b.g] || a.r - b.r);
    D.rowPos = {}; D.rows.forEach((o, k) => { D.rowPos[o.r] = k; });
    return D;
  }

  // ---- arena ----
  const W = 420, PAD = 10;
  const sx = x => PAD + (x + E.L) / (2 * E.L) * (W - 2 * PAD), sy = y => PAD + (E.L - y) / (2 * E.L) * (W - 2 * PAD);
  const sc = v => v / (2 * E.L) * (W - 2 * PAD);
  function arrow(g, x0, y0, vx, vy, col, dash, w) {
    const k = 1.1, x1 = sx(x0 + k * vx), y1 = sy(y0 + k * vy), ang = Math.atan2(y1 - sy(y0), x1 - sx(x0)), len = Math.hypot(x1 - sx(x0), y1 - sy(y0));
    if (len < 2) return;
    mk(g, "line", { x1: sx(x0), y1: sy(y0), x2: x1, y2: y1, stroke: col, "stroke-width": w, "stroke-dasharray": dash || "none", "stroke-linecap": "round" });
    const h = 5;
    mk(g, "path", { d: `M${x1},${y1} L${x1 - h * Math.cos(ang - 0.45)},${y1 - h * Math.sin(ang - 0.45)} L${x1 - h * Math.cos(ang + 0.45)},${y1 - h * Math.sin(ang + 0.45)} Z`, fill: col });
  }
  function drawArena() {
    arena.innerHTML = "";
    const P = E.p[t], X = E.x[t], Z = E.z[t], act = E.active[t];
    mk(arena, "rect", { x: PAD, y: PAD, width: W - 2 * PAD, height: W - 2 * PAD, fill: "#fff", stroke: C.ink, "stroke-width": 2 });
    const inner = E.L - E.rw;
    mk(arena, "rect", { x: sx(-inner), y: sy(inner), width: sc(2 * inner), height: sc(2 * inner), fill: "none", stroke: C.line, "stroke-dasharray": "4 4" });
    // trails
    const t0 = Math.max(0, t - 60);
    for (let i = 0; i < E.n_robots; i++) {
      const pts = [];
      for (let s = t0; s <= t; s++) pts.push(sx(E.p[s][i][0]).toFixed(1) + "," + sy(E.p[s][i][1]).toFixed(1));
      mk(arena, "polyline", { points: pts.join(" "), fill: "none", stroke: C.gray, "stroke-opacity": 0.35, "stroke-width": 1.5 });
    }
    // goals
    const gs = 7;
    E.goals.forEach((g, i) => {
      const done = Math.hypot(P[i][0] - g[0], P[i][1] - g[1]) < 0.05;
      mk(arena, "rect", { x: sx(g[0]) - gs / 2, y: sy(g[1]) - gs / 2, width: gs, height: gs, fill: done ? C.ink : "none", stroke: C.ink, "stroke-width": 1.2 });
    });
    // binding constraints
    const ringed = new Set(), pairs = [];
    act.forEach(r => {
      const o = rowInfo(r);
      if (o.g === "pair") {
        pairs.push(o);
      } else if (o.g === "wall") {
        const q = P[o.robot], half = 0.35;
        const seg = { right: [E.L, q[1] - half, E.L, q[1] + half], left: [-E.L, q[1] - half, -E.L, q[1] + half],
          top: [q[0] - half, E.L, q[0] + half, E.L], bottom: [q[0] - half, -E.L, q[0] + half, -E.L] }[o.side];
        mk(arena, "line", { x1: sx(seg[0]), y1: sy(seg[1]), x2: sx(seg[2]), y2: sy(seg[3]), stroke: C.wall, "stroke-width": 6, "stroke-linecap": "round" });
      } else ringed.add(o.robot);
    });
    // robots: disks of radius ds/2, so touching disks are at the safety distance
    for (let i = 0; i < E.n_robots; i++) {
      const q = P[i];
      mk(arena, "circle", { cx: sx(q[0]), cy: sy(q[1]), r: sc(E.ds / 2), fill: C.grayL, stroke: ringed.has(i) ? C.speed : C.ink, "stroke-width": ringed.has(i) ? 3 : 1.2 });
      if (E.n_robots <= 8) mk(arena, "text", { x: sx(q[0]), y: sy(q[1]) + 4, "text-anchor": "middle", class: "rb-id" }, i + 1);
    }
    // pair links on top: at the safety distance the disks touch and would hide them
    pairs.forEach(o => mk(arena, "line", { x1: sx(P[o.i][0]), y1: sy(P[o.i][1]), x2: sx(P[o.j][0]), y2: sy(P[o.j][1]), stroke: C.pair, "stroke-width": 3.5, "stroke-linecap": "round", "stroke-opacity": 0.9 }));
    for (let i = 0; i < E.n_robots; i++) {
      const q = P[i];
      arrow(arena, q[0], q[1], Z[i][0], Z[i][1], C.gray, "3 3", 1.4);
      arrow(arena, q[0], q[1], X[i][0], X[i][1], C.ink, null, 1.8);
    }
  }

  // ---- raster of binding constraints over time ----
  const RW_ = 400, RL = 8, RT = 6;
  let rowH = 4, RH = 200;
  function drawRaster() {
    raster.innerHTML = "";
    const nr = E.rows.length;
    rowH = Math.max(2.5, Math.min(7, 190 / nr)); RH = RT + nr * rowH + 22;
    raster.setAttribute("viewBox", `0 0 ${RW_} ${RH.toFixed(0)}`);
    const cw = (RW_ - RL - 4) / E.T;
    // group bands
    GROUPS.forEach(([g, , col]) => {
      const ks = E.rows.map((o, k) => (o.g === g ? k : -1)).filter(k => k >= 0);
      if (!ks.length) return;
      mk(raster, "rect", { x: 0, y: RT + ks[0] * rowH, width: 4, height: ks.length * rowH, fill: col });
    });
    // binding cells, merged into runs per row
    const runs = {};
    E.active.forEach((a, s) => a.forEach(r => { (runs[r] = runs[r] || []).push(s); }));
    for (const r in runs) {
      const k = E.rowPos[r], o = E.rows[k], col = GROUPS.find(g => g[0] === o.g)[2];
      const S = runs[r];
      let a = S[0], b = S[0];
      const flush = () => { const el = mk(raster, "rect", { x: RL + a * cw, y: RT + k * rowH, width: Math.max(cw, (b - a + 1) * cw), height: Math.max(1.5, rowH - 0.6), fill: col }); mk(el, "title", {}, o.label); };
      for (let m = 1; m < S.length; m++) { if (S[m] === b + 1) b = S[m]; else { flush(); a = b = S[m]; } }
      flush();
    }
    const ax = RT + nr * rowH + 4;
    mk(raster, "line", { x1: RL, x2: RW_ - 4, y1: ax, y2: ax, stroke: C.line });
    mk(raster, "text", { x: RL, y: ax + 14, class: "rb-tick" }, "0 s");
    mk(raster, "text", { x: RW_ - 4, y: ax + 14, "text-anchor": "end", class: "rb-tick" }, ((E.T - 1) * E.dt).toFixed(1) + " s");
    mk(raster, "line", { id: "rb-cursor", x1: 0, x2: 0, y1: RT - 3, y2: ax, stroke: C.ink, "stroke-width": 1.5 });
    placeCursor();
  }
  function placeCursor() {
    const c = document.getElementById("rb-cursor");
    if (!c) return;
    const x = RL + (t + 0.5) * (RW_ - RL - 4) / E.T;
    c.setAttribute("x1", x); c.setAttribute("x2", x);
  }

  function readout() {
    const a = E.active[t], cnt = { pair: 0, wall: 0, speed: 0 };
    a.forEach(r => { cnt[rowInfo(r).g] += 1; });
    $("rb-time").textContent = (t * E.dt).toFixed(2) + " s";
    $("rb-now").innerHTML = `<b>${a.length}</b> binding now: <span style="color:${C.pair}">${cnt.pair} pair${cnt.pair === 1 ? "" : "s"}</span>, ` +
      `<span style="color:${C.wall}">${cnt.wall} wall</span>, <span style="color:${C.speed}">${cnt.speed} speed</span>`;
    $("rb-sets").innerHTML = `Distinct binding patterns so far: <b>${E.distinct[t]}</b> in ${t + 1} steps<br>Robots at goal: <b>${E.atGoal[t]}</b> / ${E.n_robots}`;
    $("rb-t").value = t;
  }
  function render() { drawArena(); placeCursor(); readout(); }

  // ---- playback ----
  function frame(ts) {
    if (!playing) return;
    if (last) acc += (ts - last) / 1000;
    last = ts;
    const stepT = E.dt / (+$("rb-speed").value);
    let moved = false;
    while (acc >= stepT) { acc -= stepT; t += 1; moved = true; if (t >= E.T) { t = E.T - 1; setPlaying(false); break; } }
    if (moved) render();
    requestAnimationFrame(frame);
  }
  function setPlaying(on) {
    if (on && t >= E.T - 1) t = 0;
    playing = on; last = 0; acc = 0;
    $("rb-play").innerHTML = on ? '<i class="fa-solid fa-pause" aria-hidden="true"></i> Pause' : '<i class="fa-solid fa-play" aria-hidden="true"></i> Play';
    if (on) requestAnimationFrame(frame);
  }
  async function load(key) {
    if (!cache[key]) cache[key] = prepare(await (await fetch(EPISODES[key])).json());
    E = cache[key]; t = 0;
    $("rb-t").max = E.T - 1;
    document.querySelectorAll("#robots-demo .seg button").forEach(b => b.classList.toggle("on", b.dataset.ep === key));
    drawRaster(); render();
  }

  $("rb-play").addEventListener("click", () => setPlaying(!playing));
  $("rb-t").addEventListener("input", e => { setPlaying(false); t = +e.target.value; render(); });
  raster.addEventListener("click", e => {
    const pt = raster.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const x = pt.matrixTransform(raster.getScreenCTM().inverse()).x;
    setPlaying(false); t = Math.max(0, Math.min(E.T - 1, Math.floor((x - RL) / ((RW_ - RL - 4) / E.T)))); render();
  });
  document.querySelectorAll("#robots-demo .seg button").forEach(b => b.addEventListener("click", () => { setPlaying(false); load(b.dataset.ep); }));
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  load("n8_circle").then(() => {
    if (reduce || !("IntersectionObserver" in window)) return;
    let started = false;
    new IntersectionObserver((es, obs) => {
      if (!started && es[0].isIntersecting) { started = true; setPlaying(true); obs.disconnect(); }
    }, { threshold: 0.5 }).observe(arena);
  });
})();
