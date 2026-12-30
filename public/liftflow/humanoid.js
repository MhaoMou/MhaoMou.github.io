// Humanoid behind per-limb power caps: replay of held-out test episodes of the public SAC policy (states from the data,
// poses by MuJoCo forward kinematics). At every recorded state, the data action and 8 draws of each method are compared
// by which limbs sit exactly at their power cap sum_{i in limb} |w_i a_i| = c. Exported by export_humanoid.py from a
// rerun of seed 0 (run_swarm.py, and run_swarm_cal.py for full LiftFlow, --dense-eps 3 --dense-draws 8). Bitmask bit k = limb k at its cap.
(function () {
  "use strict";
  const root = document.getElementById("hum-demo");
  if (!root) return;
  const C = { ink: "#1E1B3A", pink: "#D61F69", pinkL: "#FCE1EC", body: "#E4E1EA", gray: "#7A7490", line: "#dcd9e4" };
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const mk = (parent, tag, at, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (text !== undefined) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  const METHODS = ["FM + project", "Face classifier", "Per-constraint classifier", "Censored mixture", "Flow on the mixture",
    "LiftFlow, EM lift only", "LiftFlow"];
  const OURS = "LiftFlow";
  const cache = {};
  let index = [], E = null, ep = 0, meth = OURS, k = 0, t = 0, playing = false, last = 0, acc = 0;
  let yaw = -0.9;
  const tilt = 0.22;

  const bits = v => [0, 1, 2, 3, 4].filter(j => (v >> j) & 1);
  const names = v => { const b = bits(v); return b.length ? b.map(j => E.limbs[j]).join(", ") : "none"; };

  // ---- one humanoid, orthographic camera following the pelvis ----
  const VW = 300, S = 172, GY = 284;
  function project(p, c) {
    const x = p[0] - c[0], y = p[1] - c[1], z = p[2];
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const xr = x * cy - y * sy, yr = x * sy + y * cy;
    return [VW / 2 + S * xr, GY - S * (z * Math.cos(tilt) + yr * Math.sin(tilt)), yr * Math.cos(tilt) - z * Math.sin(tilt)];
  }
  function drawBody(svg, mask) {
    svg.innerHTML = "";
    const F = E.frames[t], c = F[E.pelvis];
    // ground grid, 0.5 m spacing, scrolling with the walk
    const g = mk(svg, "g", { stroke: C.line, "stroke-width": 1 });
    const R = 1.5, h = 0.5;
    for (let a = Math.ceil((c[0] - R) / h) * h; a <= c[0] + R; a += h) {
      const p = project([a, c[1] - R, 0], c), q = project([a, c[1] + R, 0], c);
      mk(g, "line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1] });
    }
    for (let b = Math.ceil((c[1] - R) / h) * h; b <= c[1] + R; b += h) {
      const p = project([c[0] - R, b, 0], c), q = project([c[0] + R, b, 0], c);
      mk(g, "line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1] });
    }
    const sh = project([c[0], c[1], 0], c);
    mk(svg, "ellipse", { cx: sh[0], cy: sh[1], rx: 0.35 * S, ry: 0.35 * S * Math.sin(tilt), fill: C.ink, "fill-opacity": 0.08 });
    // geoms, far to near
    const parts = E.geoms.map((gm, i) => {
      const f = F[i];
      if (gm.cap) { const a = project(f.slice(0, 3), c), b = project(f.slice(3), c); return { gm, a, b, d: (a[2] + b[2]) / 2 }; }
      const a = project(f, c); return { gm, a, d: a[2] };
    }).sort((u, v) => v.d - u.d);
    parts.forEach(({ gm, a, b }) => {
      const on = gm.limb >= 0 && ((mask >> gm.limb) & 1), fill = on ? C.pink : C.body, w = 2 * gm.r * S;
      if (b) {
        mk(svg, "line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: C.ink, "stroke-width": w + 2.4, "stroke-linecap": "round" });
        mk(svg, "line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: fill, "stroke-width": w, "stroke-linecap": "round" });
      } else mk(svg, "circle", { cx: a[0], cy: a[1], r: gm.r * S, fill, stroke: C.ink, "stroke-width": 1.2 });
    });
  }

  // ---- raster: per limb, the data (black) and the share of the 8 draws at the cap (pink) ----
  const RW = 300, RL = 70, RT = 4, BAND = 26, RH = RT + 5 * BAND + 20;
  function drawRaster() {
    const svg = $("hum-raster");
    svg.innerHTML = "";
    svg.setAttribute("viewBox", `0 0 ${RW} ${RH}`);
    const M = E.methods[meth], cw = (RW - RL - 4) / E.T, K = M[0].length;
    for (let j = 0; j < 5; j++) {
      const y0 = RT + j * BAND;
      mk(svg, "text", { x: RL - 6, y: y0 + 15, "text-anchor": "end", class: "race-tick" }, E.limbs[j]);
      mk(svg, "rect", { x: RL, y: y0 + 2, width: RW - RL - 4, height: BAND - 6, fill: "#fff", stroke: C.line });
      for (let s = 0; s < E.T; s++) {
        if ((E.data[s] >> j) & 1) mk(svg, "rect", { x: RL + s * cw, y: y0 + 3, width: Math.max(cw, 0.6), height: 7, fill: C.ink });
        let n = 0;
        for (let q = 0; q < K; q++) n += (M[s][q] >> j) & 1;
        if (n) mk(svg, "rect", { x: RL + s * cw, y: y0 + 11, width: Math.max(cw, 0.6), height: 9, fill: C.pink, "fill-opacity": (n / K).toFixed(2) });
      }
    }
    const ax = RT + 5 * BAND + 2;
    mk(svg, "text", { x: RL, y: ax + 13, class: "race-tick" }, "0 s");
    mk(svg, "text", { x: RW - 4, y: ax + 13, "text-anchor": "end", class: "race-tick" }, ((E.T - 1) * E.dt).toFixed(1) + " s");
    mk(svg, "line", { id: "hum-cursor", x1: 0, x2: 0, y1: RT, y2: ax, stroke: C.ink, "stroke-width": 1.5 });
    // share of steps at the cap over the episode
    const fd = [0, 0, 0, 0, 0], fm = [0, 0, 0, 0, 0];
    for (let s = 0; s < E.T; s++) for (let j = 0; j < 5; j++) {
      fd[j] += ((E.data[s] >> j) & 1) / E.T;
      for (let q = 0; q < K; q++) fm[j] += ((M[s][q] >> j) & 1) / (E.T * K);
    }
    $("hum-freq").innerHTML = "Share of steps at the cap, " + E.limbs.map((l, j) =>
      `${l}: <b style="color:${C.pink}">${(100 * fm[j]).toFixed(0)}%</b> vs ${(100 * fd[j]).toFixed(0)}%`).join("; ") + " (method vs data).";
    placeCursor();
  }
  function placeCursor() {
    const c = $("hum-cursor");
    if (!c) return;
    const x = RL + (t + 0.5) * (RW - RL - 4) / E.T;
    c.setAttribute("x1", x); c.setAttribute("x2", x);
  }

  function render() {
    const md = E.data[t], mm = E.methods[meth][t][k];
    drawBody($("hum-d"), md);
    drawBody($("hum-m"), mm);
    $("hum-stat-d").innerHTML = `At the power cap: <b>${names(md)}</b>`;
    $("hum-stat-m").innerHTML = `At the power cap: <b>${names(mm)}</b> <span style="color:${C.gray}">(draw ${k + 1} of ${E.methods[meth][t].length})</span>`;
    $("hum-time").textContent = (t * E.dt).toFixed(2) + " s";
    $("hum-t").value = t;
    placeCursor();
  }

  // ---- playback ----
  function frame(ts) {
    if (!playing) return;
    if (last) acc += (ts - last) / 1000;
    last = ts;
    const stepT = E.dt / (+$("hum-speed").value);
    let moved = false;
    while (acc >= stepT) { acc -= stepT; t += 1; moved = true; if (t >= E.T) { t = E.T - 1; setPlaying(false); break; } }
    if (moved) render();
    requestAnimationFrame(frame);
  }
  function setPlaying(on) {
    if (on && t >= E.T - 1) t = 0;
    playing = on; last = 0; acc = 0;
    $("hum-play").innerHTML = on ? '<i class="fa-solid fa-pause" aria-hidden="true"></i> Pause' : '<i class="fa-solid fa-play" aria-hidden="true"></i> Play';
    if (on) requestAnimationFrame(frame);
  }
  async function load(i) {
    const f = index[i].file;
    if (!cache[f]) {
      const D = await (await fetch("humanoid/" + f + "?v=20261230")).json();
      D.T = D.frames.length;
      D.pelvis = D.geoms.findIndex(g => g.name === "butt");
      cache[f] = D;
    }
    E = cache[f]; ep = i; t = 0;
    $("hum-t").max = E.T - 1;
    document.querySelectorAll("#hum-eps button").forEach(b => b.classList.toggle("on", +b.dataset.ep === i));
    document.querySelectorAll("#hum-methods button").forEach(b => { b.disabled = !E.methods[b.dataset.m]; });
    if (!E.methods[meth]) meth = E.methods[OURS] ? OURS : Object.keys(E.methods)[0];
    setMethod(meth);
  }
  function setMethod(m) {
    meth = m;
    document.querySelectorAll("#hum-methods button").forEach(b => b.classList.toggle("on", b.dataset.m === m));
    $("hum-title-m").textContent = m;
    drawRaster(); render();
  }

  // ---- controls ----
  const segM = $("hum-methods");
  METHODS.forEach(m => { const b = segM.appendChild(document.createElement("button")); b.type = "button"; b.dataset.m = m; b.textContent = m;
    b.addEventListener("click", () => setMethod(m)); });
  $("hum-play").addEventListener("click", () => setPlaying(!playing));
  $("hum-draw").addEventListener("click", () => { k = (k + 1) % E.methods[meth][t].length; render(); });
  $("hum-t").addEventListener("input", e => { setPlaying(false); t = +e.target.value; render(); });
  $("hum-raster").addEventListener("click", e => {
    const svg = $("hum-raster"), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const x = pt.matrixTransform(svg.getScreenCTM().inverse()).x;
    setPlaying(false); t = Math.max(0, Math.min(E.T - 1, Math.floor((x - RL) / ((RW - RL - 4) / E.T)))); render();
  });
  ["hum-d", "hum-m"].forEach(id => {      // drag to turn the camera (both views together)
    const svg = $(id);
    let x0 = null;
    svg.addEventListener("pointerdown", e => { x0 = e.clientX; svg.setPointerCapture(e.pointerId); });
    svg.addEventListener("pointermove", e => { if (x0 === null) return; yaw += (e.clientX - x0) * 0.01; x0 = e.clientX; if (!playing) render(); });
    svg.addEventListener("pointerup", () => { x0 = null; });
  });

  fetch("humanoid/humanoid_index.json").then(r => r.json()).then(ix => {
    index = ix;
    const seg = $("hum-eps");
    ix.forEach((o, i) => { const b = seg.appendChild(document.createElement("button")); b.type = "button"; b.dataset.ep = i;
      b.textContent = `Episode ${i + 1} (${(o.steps * 0.015).toFixed(0)} s)`;
      b.addEventListener("click", () => { setPlaying(false); load(i); }); });
    return load(0);
  }).then(() => {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) return;
    let started = false;
    new IntersectionObserver((es, obs) => {
      if (!started && es[0].isIntersecting) { started = true; setPlaying(true); obs.disconnect(); }
    }, { threshold: 0.4 }).observe($("hum-d"));
  });
})();
