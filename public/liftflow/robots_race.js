// Closed-loop race: the data's controller and three learned policies, rolled out from the same starts and goals
// (16 coupled robots, one training seed). Episodes are the first circle-swap and random-goal episodes of the run's 100,
// chosen by index, not by outcome; race_summary.json holds the aggregate over all 100.
(function () {
  "use strict";
  const root = document.getElementById("race-demo");
  if (!root) return;
  const C = { ink: "#1E1B3A", pair: "#D61F69", wall: "#E26A12", speed: "#1C8FB0", gray: "#7A7490", grayL: "#F0EEF4", line: "#dcd9e4", good: "#1C8FB0", bad: "#6B2FA0" };
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const mk = (parent, tag, at, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (text !== undefined) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  const DIR = "robots/";
  const cache = {};
  let S = null, E = null, t = 0, playing = false, last = 0, acc = 0, panels = [];

  function rowKind(r, n2) { return r < 2 * n2 ? "speed" : r < 4 * n2 ? "wall" : "pair"; }

  function prepare(D) {
    const n2 = 2 * D.n_robots;
    D.T = Math.max(...D.methods.map(m => m.p.length));
    D.methods.forEach(m => {
      m.pairCount = m.active.map(a => a.filter(r => rowKind(r, n2) === "pair").length);
      m.home = m.p.map(P => P.filter((q, i) => Math.hypot(q[0] - D.goals[i][0], q[1] - D.goals[i][1]) < 0.1).length);
    });
    D.maxPairs = Math.max(1, ...D.methods.flatMap(m => m.pairCount));
    return D;
  }

  // ---- one panel: arena + contacts sparkline ----
  const W = 300, PAD = 6;
  function buildPanels() {
    const grid = $("race-grid");
    grid.innerHTML = "";
    panels = E.methods.map((m, k) => {
      const div = document.createElement("div");
      div.className = "race-panel" + (m.key === "truth" ? " truth" : "") + (m.key.startsWith("LiftEM") ? " ours" : "");
      div.innerHTML = `<div class="race-title">${m.label}</div>`;
      const arena = document.createElementNS(NS, "svg");
      arena.setAttribute("viewBox", `0 0 ${W} ${W}`);
      arena.setAttribute("role", "img");
      arena.setAttribute("aria-label", `${m.label}: robots at the current time step`);
      div.appendChild(arena);
      const stat = document.createElement("div");
      stat.className = "race-stat";
      div.appendChild(stat);
      const spark = document.createElementNS(NS, "svg");
      spark.setAttribute("viewBox", `0 0 ${W} 64`);
      spark.setAttribute("aria-label", `${m.label}: number of robot pairs at the safety distance over time; gray: the truth`);
      div.appendChild(spark);
      grid.appendChild(div);
      drawSpark(spark, m);
      return { m, arena, stat, spark };
    });
  }
  function drawSpark(svg, m) {
    const H = 64, top = 6, bot = 50, x = s => 4 + s * (W - 8) / (E.T - 1), y = v => bot - (bot - top) * v / E.maxPairs;
    const truth = E.methods[0];
    const path = c => c.map((v, s) => `${x(s).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    mk(svg, "polygon", { points: `${x(0)},${bot} ${path(m.pairCount)} ${x(m.pairCount.length - 1)},${bot}`, fill: C.pair, "fill-opacity": m.key === "truth" ? 0.18 : 0.28 });
    mk(svg, "polyline", { points: path(m.pairCount), fill: "none", stroke: C.pair, "stroke-width": 1.2 });
    if (m.key !== "truth") mk(svg, "polyline", { points: path(truth.pairCount), fill: "none", stroke: C.ink, "stroke-width": 1, "stroke-dasharray": "3 2", "stroke-opacity": 0.7 });
    mk(svg, "line", { x1: 4, x2: W - 4, y1: bot, y2: bot, stroke: C.line });
    mk(svg, "text", { x: 4, y: H - 2, class: "race-tick" }, "pairs at the safety distance" + (m.key === "truth" ? "" : " (dashed: truth)"));
    mk(svg, "line", { class: "race-cursor", x1: 0, x2: 0, y1: top - 4, y2: bot, stroke: C.ink, "stroke-width": 1.2 });
  }
  function drawArena(pn) {
    const svg = pn.arena, m = pn.m, s = Math.min(t, m.p.length - 1), P = m.p[s], X = m.x[s], act = m.active[s];
    const sx = v => PAD + (v + E.L) / (2 * E.L) * (W - 2 * PAD), sy = v => PAD + (E.L - v) / (2 * E.L) * (W - 2 * PAD), sc = v => v / (2 * E.L) * (W - 2 * PAD);
    svg.innerHTML = "";
    mk(svg, "rect", { x: PAD, y: PAD, width: W - 2 * PAD, height: W - 2 * PAD, fill: "#fff", stroke: C.ink, "stroke-width": 1.5 });
    const t0 = Math.max(0, s - 50);
    for (let i = 0; i < E.n_robots; i++) {
      const pts = [];
      for (let u = t0; u <= s; u++) pts.push(sx(m.p[u][i][0]).toFixed(1) + "," + sy(m.p[u][i][1]).toFixed(1));
      mk(svg, "polyline", { points: pts.join(" "), fill: "none", stroke: C.gray, "stroke-opacity": 0.35, "stroke-width": 1.2 });
    }
    E.goals.forEach((g, i) => {
      const done = Math.hypot(P[i][0] - g[0], P[i][1] - g[1]) < 0.1;
      mk(svg, "rect", { x: sx(g[0]) - 3, y: sy(g[1]) - 3, width: 6, height: 6, fill: done ? C.ink : "none", stroke: C.ink, "stroke-width": 1 });
    });
    const n2 = 2 * E.n_robots, ringed = new Set(), pairs = [];
    act.forEach(r => {
      const kind = rowKind(r, n2);
      if (kind === "speed") ringed.add((r % n2) >> 1);
      else if (kind === "pair") pairs.push(E.pairs[r - 4 * n2]);
      else {
        const k = r % n2, i = k >> 1, up = r < 3 * n2, q = P[i], h = 0.35;
        const seg = (k & 1) ? [q[0] - h, up ? E.L : -E.L, q[0] + h, up ? E.L : -E.L] : [up ? E.L : -E.L, q[1] - h, up ? E.L : -E.L, q[1] + h];
        mk(svg, "line", { x1: sx(seg[0]), y1: sy(seg[1]), x2: sx(seg[2]), y2: sy(seg[3]), stroke: C.wall, "stroke-width": 5, "stroke-linecap": "round" });
      }
    });
    for (let i = 0; i < E.n_robots; i++)
      mk(svg, "circle", { cx: sx(P[i][0]), cy: sy(P[i][1]), r: sc(E.ds / 2), fill: C.grayL, stroke: ringed.has(i) ? C.speed : C.ink, "stroke-width": ringed.has(i) ? 2.4 : 1 });
    pairs.forEach(([i, j]) => mk(svg, "line", { x1: sx(P[i][0]), y1: sy(P[i][1]), x2: sx(P[j][0]), y2: sy(P[j][1]), stroke: C.pair, "stroke-width": 2.6, "stroke-linecap": "round", "stroke-opacity": 0.9 }));
    for (let i = 0; i < E.n_robots; i++) {
      const x0 = sx(P[i][0]), y0 = sy(P[i][1]), x1 = sx(P[i][0] + 1.0 * X[i][0]), y1 = sy(P[i][1] + 1.0 * X[i][1]);
      if (Math.hypot(x1 - x0, y1 - y0) > 1.5) mk(svg, "line", { x1: x0, y1: y0, x2: x1, y2: y1, stroke: C.ink, "stroke-width": 1.4, "stroke-linecap": "round" });
    }
    const home = m.home[s], done = m.all_home_step !== null && s >= m.all_home_step;
    pn.stat.innerHTML = `home <b>${home}</b>/${E.n_robots} &middot; pairs in contact <b>${m.pairCount[s]}</b>` +
      (done ? ` &middot; <span class="race-done">all home at ${(m.all_home_step * E.dt).toFixed(1)} s</span>` :
        (t >= E.T - 1 ? ` &middot; <span class="race-fail">not all home by ${((E.T - 1) * E.dt).toFixed(0)} s</span>` : ""));
    const c = pn.spark.querySelector(".race-cursor"), xc = 4 + s * (W - 8) / (E.T - 1);
    c.setAttribute("x1", xc); c.setAttribute("x2", xc);
  }
  function render() {
    panels.forEach(drawArena); $("race-time").textContent = (t * E.dt).toFixed(1) + " s"; $("race-t").value = t;
    document.dispatchEvent(new CustomEvent("liftflow:race-time", { detail: t * E.dt }));      // temporal.js cursor
  }

  // ---- aggregate over all episodes ----
  function summary() {
    const box = $("race-summary"), keys = Object.keys(S.summary);
    const rows = keys.map(k => {
      const m = S.summary[k], truth = k === "truth";
      return `<tr class="${k.startsWith("LiftEM") ? "ours" : truth ? "ref" : ""}"><td>${m.label}</td><td class="c">${(100 * m.final_success).toFixed(0)}%</td>` +
        `<td class="c">${m.t_goal_mean.toFixed(1)} s</td><td class="c">${truth ? "&ndash;" : m.t_goal_w1.toFixed(2) + " s"}</td>` +
        `<td class="c">${(100 * m.collision_rate).toFixed(0)}%</td></tr>`;
    }).join("");
    box.innerHTML = `<table><thead><tr><th>Over all ${S.episodes} episodes</th><th class="c">All home</th><th class="c">Mean time to goal</th><th class="c">Time-to-goal gap to truth (W<sub>1</sub>)</th><th class="c">Collisions</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  // ---- playback ----
  function frame(ts) {
    if (!playing) return;
    if (last) acc += (ts - last) / 1000;
    last = ts;
    const stepT = E.dt / (+$("race-speed").value);
    let moved = false;
    while (acc >= stepT) { acc -= stepT; t += 1; moved = true; if (t >= E.T - 1) { t = E.T - 1; setPlaying(false); break; } }
    if (moved) render();
    requestAnimationFrame(frame);
  }
  function setPlaying(on) {
    if (on && t >= E.T - 1) t = 0;
    playing = on; last = 0; acc = 0;
    $("race-play").innerHTML = on ? '<i class="fa-solid fa-pause" aria-hidden="true"></i> Pause' : '<i class="fa-solid fa-play" aria-hidden="true"></i> Play';
    if (on) requestAnimationFrame(frame);
  }
  async function load(k) {
    if (!cache[k]) cache[k] = prepare(await (await fetch(`${DIR}race_ep${k}.json`)).json());
    E = cache[k]; t = 0;
    $("race-t").max = E.T - 1;
    document.querySelectorAll("#race-demo .seg button").forEach(b => b.classList.toggle("on", +b.dataset.ep === k));
    buildPanels(); render();
  }
  async function init() {
    S = await (await fetch(`${DIR}race_summary.json`)).json();
    let nc = 0, nr = 0;
    $("race-eps").innerHTML = S.picked.map((k, i) => `<button type="button" data-ep="${k}">${S.picked_circle[i] ? "circle swap " + (++nc) : "random goals " + (++nr)}</button>`).join("");
    document.querySelectorAll("#race-demo .seg button").forEach(b => b.addEventListener("click", () => { setPlaying(false); load(+b.dataset.ep); }));
    summary();
    await load(S.picked[0]);
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) return;
    let started = false;
    new IntersectionObserver((es, obs) => { if (!started && es[0].isIntersecting) { started = true; setPlaying(true); obs.disconnect(); } }, { threshold: 0.4 }).observe($("race-grid"));
  }
  $("race-play").addEventListener("click", () => setPlaying(!playing));
  $("race-t").addEventListener("input", e => { setPlaying(false); t = +e.target.value; render(); });
  init();
})();
