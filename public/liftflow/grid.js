// Congestion on the IEEE 118-bus network (grid118.json, exported from seed 0 of the paper's DC-OPF runs). For a held-out
// operating condition (loads and renewables), the data are 100 OPF solves with fresh hidden costs and each method gives
// 100 samples; a line is congested when its flow limit binds. Conditions are the first held-out inputs by index.
(function () {
  "use strict";
  const root = document.getElementById("grid-demo");
  if (!root) return;
  const C = { ink: "#1E1B3A", ours: "#D61F69", oursL: "#FCE1EC", edge: "#1C8FB0", vtx: "#E26A12", gray: "#7A7490", grayL: "#F0EEF4", line: "#dcd9e4", muted: "#4a4760" };
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const mk = (parent, tag, at, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (text !== undefined) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  let G = null, mi = 2, inp = 0, draw = { d: 0, m: 0 }, hover = -1, seed = 3;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const W = 300, PAD = 10;
  const sx = v => PAD + v[0] * (W - 2 * PAD), sy = v => PAD + v[1] * (W - 2 * PAD);
  const lname = l => `${G.lines[l][0] + 1}\u2013${G.lines[l][1] + 1}`;

  function map(svg, src, sample) {
    svg.innerHTML = "";
    const freq = inp < 0 ? src.pooled : src.freq[inp];
    G.branches.forEach(([a, b]) => mk(svg, "line", { x1: sx(G.xy[a]), y1: sy(G.xy[a]), x2: sx(G.xy[b]), y2: sy(G.xy[b]), stroke: C.line, "stroke-width": 1.1 }));
    freq.forEach((f, l) => {
      if (f < 0.005) return;
      const [a, b] = G.lines[l];
      mk(svg, "line", { x1: sx(G.xy[a]), y1: sy(G.xy[a]), x2: sx(G.xy[b]), y2: sy(G.xy[b]), stroke: C.ours, "stroke-opacity": 0.22, "stroke-width": 2 + 9 * f, "stroke-linecap": "round" });
    });
    if (sample) sample.forEach(l => {
      const [a, b] = G.lines[l];
      mk(svg, "line", { x1: sx(G.xy[a]), y1: sy(G.xy[a]), x2: sx(G.xy[b]), y2: sy(G.xy[b]), stroke: C.ours, "stroke-width": 3.2, "stroke-linecap": "round" });
    });
    if (hover >= 0) {
      const [a, b] = G.lines[hover];
      mk(svg, "line", { x1: sx(G.xy[a]), y1: sy(G.xy[a]), x2: sx(G.xy[b]), y2: sy(G.xy[b]), stroke: C.ink, "stroke-width": 1.6, "stroke-dasharray": "3 2" });
    }
    const gen = new Set(G.gen_bus), ren = new Set(G.ren_bus);
    G.xy.forEach((p, k) => {
      if (gen.has(k)) mk(svg, "rect", { x: sx(p) - 2.6, y: sy(p) - 2.6, width: 5.2, height: 5.2, fill: C.ink });
      else if (ren.has(k)) mk(svg, "circle", { cx: sx(p), cy: sy(p), r: 3, fill: "#fff", stroke: C.edge, "stroke-width": 1.6 });
      else mk(svg, "circle", { cx: sx(p), cy: sy(p), r: 1.5, fill: C.gray });
    });
  }

  function bars() {
    const svg = $("grid-bars"), M = G.methods[mi], fd = inp < 0 ? G.data.pooled : G.data.freq[inp], fm = inp < 0 ? M.pooled : M.freq[inp];
    const L = fd.map((v, l) => l).filter(l => fd[l] >= 0.02 || fm[l] >= 0.02).sort((a, b) => fd[b] - fd[a] || fm[b] - fm[a]).slice(0, 10);
    const rowH = 21, h = 8 + rowH * Math.max(L.length, 1);
    svg.setAttribute("viewBox", `0 0 ${W} ${h}`);
    svg.innerHTML = "";
    const x0 = 62, x1 = W - 44;
    if (!L.length) mk(svg, "text", { x: 0, y: 18, class: "race-tick" }, "no congested line");
    L.forEach((l, k) => {
      const y = 4 + rowH * k, g = mk(svg, "g", { class: "hit", tabindex: 0, "data-l": l });
      mk(g, "rect", { x: 0, y: y - 2, width: W, height: rowH, fill: "#fff", "fill-opacity": 0 });
      mk(g, "text", { x: 0, y: y + 12, class: "race-tick" }, "line " + lname(l));
      mk(g, "rect", { x: x0, y, width: x1 - x0, height: 13, rx: 3, fill: C.grayL });
      mk(g, "rect", { x: x0, y, width: (x1 - x0) * fm[l], height: 13, rx: 3, fill: C.ours });
      const xd = x0 + (x1 - x0) * fd[l];
      mk(g, "line", { x1: xd, x2: xd, y1: y - 2, y2: y + 15, stroke: C.ink, "stroke-width": 2 });
      mk(g, "text", { x: W, y: y + 12, "text-anchor": "end", class: "race-tick" }, `${(100 * fm[l]).toFixed(0)}%`);
      g.addEventListener("mouseenter", () => { hover = l; maps(); });
      g.addEventListener("focus", () => { hover = l; maps(); });
      g.addEventListener("mouseleave", () => { hover = -1; maps(); });
      g.addEventListener("blur", () => { hover = -1; maps(); });
    });
  }

  function maps() {
    const M = G.methods[mi], pooled = inp < 0;
    map($("grid-map-d"), G.data, pooled ? null : G.data.samples[inp][draw.d]);
    map($("grid-map-m"), M, pooled ? null : M.samples[inp][draw.m]);
    $("grid-title-m").textContent = M.label;
    $("grid-title-m").parentElement.classList.toggle("ours", M.key === "LiftFlow");
    const fmt = s => (s && s.length ? s.map(lname).join(", ") : "none");
    $("grid-stat-d").innerHTML = pooled ? "all 200 conditions: line width = how often it is congested"
      : `this solve: congested <b>${fmt(G.data.samples[inp][draw.d])}</b>`;
    $("grid-stat-m").innerHTML = pooled ? "all 200 conditions: line width = how often it is congested"
      : `this sample: congested <b>${fmt(M.samples[inp][draw.m])}</b>`;
  }

  function readout() {
    const M = G.methods[mi], fd = inp < 0 ? G.data.pooled : G.data.freq[inp], fm = inp < 0 ? M.pooled : M.freq[inp];
    const per = a => a.reduce((s, v) => s + v, 0);
    const err = inp < 0 ? M.bind_line : M.bind_line_inputs[inp];
    const errs = G.methods.map(m => (inp < 0 ? m.bind_line : m.bind_line_inputs[inp]));
    const cls = err <= Math.min(...errs) + 1e-12 ? "good" : "bad";             // good only if lowest of the three here
    $("grid-readout").innerHTML =
      `<div>Congested lines per dispatch: <b>${per(fm).toFixed(2)}</b> (data ${per(fd).toFixed(2)})</div>` +
      `<div>Line binding-frequency error${inp < 0 ? " (all 200 conditions)" : " at this condition"}: <span class="${cls}">${err.toFixed(2)}</span></div>`;
  }

  function update() { maps(); bars(); readout(); }
  function redraw() {
    if (inp >= 0) { draw.d = Math.floor(rnd() * G.data.samples[inp].length); draw.m = Math.floor(rnd() * G.methods[mi].samples[inp].length); }
    maps();
  }

  async function init() {
    G = await (await fetch("grid118.json?v=20261230")).json();
    $("grid-inputs").innerHTML = G.inputs.map((k, i) => `<button type="button" data-in="${i}"${i === 0 ? ' class="on"' : ""}>condition ${i + 1}</button>`).join("") +
      `<button type="button" data-in="-1">all 200</button>`;
    $("grid-methods").innerHTML = G.methods.map((m, i) => `<button type="button" data-m="${i}"${i === mi ? ' class="on"' : ""}>${m.label}</button>`).join("");
    document.querySelectorAll("#grid-inputs button").forEach(b => b.addEventListener("click", () => {
      document.querySelectorAll("#grid-inputs button").forEach(x => x.classList.toggle("on", x === b));
      inp = +b.dataset.in; $("grid-draw").disabled = inp < 0; draw = { d: 0, m: 0 }; update(); }));
    document.querySelectorAll("#grid-methods button").forEach(b => b.addEventListener("click", () => {
      document.querySelectorAll("#grid-methods button").forEach(x => x.classList.toggle("on", x === b));
      mi = +b.dataset.m; draw.m = 0; update(); }));
    $("grid-draw").addEventListener("click", redraw);
    update();
  }
  init();
})();
