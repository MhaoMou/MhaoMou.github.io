// "Seven million answers": the Eastern high-load sweep (k = 4, 400 same-hour sentinels) on a map. Data from
// fast_benchmark/export_page.py: map_xy.bin (uint16 x, y per bus), map_lines.bin (uint16 x1, y1, x2, y2 per substation pair),
// map_states.json (state borders, us-atlas), all in one Albers equal-area frame; map_val.bin / map_stat.bin (uint8 per bus x 20 hours, every 5th load rank), detail.bin (float32 V[100], U[100],
// R[4][100] for one seeded random bus per group) + detail.json. Hover a bus to find the nearest drill-down bus.
(function () {
  "use strict";
  const root = document.getElementById("map-demo");
  if (!root) return;
  const C = { dark: "#1F4E79", light: "#BDD7EE", red: "#C0392B", redL: "#F4D6D2", orange: "#E69F00", V: "#9a9a9a", line: "#e3e3e3", muted: "#4a4a4a" };
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const mk = (p, tag, at, text) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (text !== undefined) e.textContent = text; p.appendChild(e); return e; };
  const fmt = (x, d = 1) => x.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
  const pct = (x, d = 1) => fmt(100 * x, d) + "%";

  const canvas = $("map-canvas"), chart = $("map-detail"), out = $("map-readout");
  let M = null, XY, LN, ST, VAL, STAT, DET = null, DJ = null, nb = 0, H = 20;
  let hi = 10, mode = "err", sel = -1, hov = -1, base = null, W = 0, Hh = 0, scale = 1, dpr = 1;
  let zm = 1, ox = 0, oy = 0;                         // view: screen = zm * map + (ox, oy), in CSS px
  const detRow = new Map();                          // bus row -> index in detail

  // ---------- colors
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const lerp = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const RAMP = [hex("#E8F1F9"), hex(C.light), hex("#6FA0CB"), hex(C.dark), hex("#0E2A44")];
  function ramp(t) { t = Math.min(1, Math.max(0, t)) * (RAMP.length - 1); const i = Math.min(RAMP.length - 2, Math.floor(t)); const c = lerp(RAMP[i], RAMP[i + 1], t - i); return `rgb(${c})`; }
  const VCOL = Array.from({ length: 256 }, (_, k) => (k === 0 ? C.red : ramp((k - 1) / 254)));
  const SCOL = [C.dark, C.dark, C.light, C.orange, C.red];

  // ---------- geometry
  function resize() {
    const w = canvas.parentElement.clientWidth;
    dpr = window.devicePixelRatio || 1;
    W = w; Hh = Math.round(w * M.map_h / 65535) + 4; scale = (w - 8) / 65535;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hh * dpr);
    canvas.style.height = Hh + "px";
    base = null; clampView();
  }
  const mx_ = x => zm * (4 + x * scale) + ox, my_ = y => zm * (2 + y * scale) + oy;
  const px = i => mx_(XY[2 * i]), py = i => my_(XY[2 * i + 1]);
  function clampView() { ox = Math.min(0, Math.max(W - W * zm, ox)); oy = Math.min(0, Math.max(Hh - Hh * zm, oy)); }
  function zoomBy(f, cx = W / 2, cy = Hh / 2) {
    const z = Math.min(32, Math.max(1, zm * f));
    ox = cx - (cx - ox) * z / zm; oy = cy - (cy - oy) * z / zm; zm = z;
    clampView(); base = null; draw();
    $("map-zout").disabled = $("map-zreset").disabled = zm <= 1;
    $("map-zin").disabled = zm >= 32;
  }

  function drawBase() {
    base = document.createElement("canvas"); base.width = canvas.width; base.height = canvas.height;
    const g = base.getContext("2d"); g.scale(dpr, dpr);
    g.strokeStyle = C.line; g.lineWidth = 0.6 * Math.min(2, Math.sqrt(zm)); g.beginPath();
    for (let k = 0; k < LN.length; k += 4) { g.moveTo(mx_(LN[k]), my_(LN[k + 1])); g.lineTo(mx_(LN[k + 2]), my_(LN[k + 3])); }
    g.stroke();
  }

  function draw() {
    if (!M) return;
    if (!base) drawBase();
    const g = canvas.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(base, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = (W > 700 ? 1.25 : 1) * Math.min(3, Math.sqrt(zm));
    const dot = (i, col, rr) => { g.fillStyle = col; g.fillRect(px(i) - rr, py(i) - rr, 2 * rr, 2 * rr); };
    if (mode === "val") {
      for (let i = 0; i < nb; i++) dot(i, VCOL[VAL[i * H + hi]], r);
    } else if (mode === "err") {
      for (const pass of [2, 0, 1, 3, 4]) for (let i = 0; i < nb; i++) {
        const s = STAT[i * H + hi] & 7; if (s !== pass) continue;
        dot(i, SCOL[s], pass >= 3 ? r + 0.9 : r);
      }
    } else {
      for (let i = 0; i < nb; i++) if (!(STAT[i * H + hi] & 8)) dot(i, C.light, r);
      for (let i = 0; i < nb; i++) if (STAT[i * H + hi] & 8) dot(i, C.red, r + 0.9);
    }
    g.strokeStyle = "rgba(40,40,40,.55)"; g.lineWidth = 0.8; g.lineJoin = "round"; g.beginPath();   // state borders, above the buses
    for (const a of ST) for (let k = 0; k < a.length; k += 2) k ? g.lineTo(mx_(a[k]), my_(a[k + 1])) : g.moveTo(mx_(a[0]), my_(a[1]));
    g.stroke();
    for (const [i, col] of [[hov, C.muted], [sel, "#000"]]) {
      if (i < 0) continue;
      g.strokeStyle = col; g.lineWidth = 1.8; g.beginPath(); g.arc(px(i), py(i), 7, 0, 2 * Math.PI); g.stroke();
    }
  }

  // ---------- readout and legend
  function hourText(j) { return `load rank ${j + 1} of 100 (hour ${M.top100[j].toLocaleString("en-US")} of 2016)`; }
  function readout() {
    const j = M.map_hours[hi];
    let n3 = 0, n4 = 0, miss = 0, sv = 0;
    for (let i = 0; i < nb; i++) { const s = STAT[i * H + hi]; if ((s & 7) === 3) n3++; if ((s & 7) === 4) n4++; if (s & 8) miss++; if ((s & 7) <= 1) sv++; }
    $("map-hour-v").textContent = hourText(j);
    const cert = M.q[j] <= M.tau;
    out.innerHTML = `Scan within \u03c4 = 0.1%: <b>${pct(M.within[j])}</b> of ${nb.toLocaleString("en-US")} buses ` +
      `(${n3.toLocaleString("en-US")} within 1%, ${n4.toLocaleString("en-US")} beyond; ${sv.toLocaleString("en-US")} exact solves or sentinels).<br>` +
      `Sentinels: \u0071\u0302 = ${fmt(100 * M.q[j], 3)}% ${cert ? '<span class="good">(certified)</span>' : '<span class="bad">(not certified at \u03c4)</span>'}; ` +
      `the lower bound holds at <b>${pct(M.coverage[j])}</b> of the other buses (target ${pct(M.summary.target)}); ${miss.toLocaleString("en-US")} misses.`;
  }
  function legend() {
    const L = $("map-legend");
    if (mode === "val") {
      const [a, b] = M.val_log10, t = [10, 30, 100, 300, 1000, 3000, 10000].filter(v => Math.log10(v) >= a - 0.05 && Math.log10(v) <= b + 0.05);
      const stops = Array.from({ length: 11 }, (_, k) => ramp(k / 10)).join(",");
      L.innerHTML = `<div class="map-ramp" style="background:linear-gradient(90deg,${stops})">` +
        t.map(v => `<span style="left:${(100 * (Math.log10(v) - a) / (b - a)).toFixed(1)}%">${v.toLocaleString("en-US")}</span>`).join("") +
        `</div><span class="it">hosting capacity \\(V\\) (MW, log scale)</span>`;
    } else if (mode === "err") {
      L.innerHTML = `<span class="it"><span class="sq" style="background:${C.dark}"></span>exact solve (construction or sentinel)</span> ` +
        `<span class="it"><span class="sq" style="background:${C.light}"></span>scan within \\(\\tau\\)</span> ` +
        `<span class="it"><span class="sq" style="background:${C.orange}"></span>within 1%</span> <span class="it"><span class="sq" style="background:${C.red}"></span>beyond 1%</span>`;
    } else {
      L.innerHTML = `<span class="it"><span class="sq" style="background:${C.light}"></span>\\(V\\ge L\\)</span> <span class="it"><span class="sq" style="background:${C.red}"></span>lower bound misses: \\(V&lt;L\\)</span>`;
    }
    if (window.renderMathInElement) renderMathInElement(L, { delimiters: [{ left: "\\(", right: "\\)", display: false }] });
  }

  // ---------- drill-down chart
  const CW = 520, CH = 250, P = { l: 52, r: 12, t: 14, b: 38 };
  function detail() {
    chart.innerHTML = "";
    const k = sel >= 0 ? detRow.get(sel) : undefined;
    if (k === undefined || !DET) {
      chart.setAttribute("viewBox", `0 0 ${CW} 60`);
      mk(chart, "text", { x: 0, y: 30, class: "tick" }, DET ? "Click a bus on the map (nearest highlighted bus)." : "Loading the drill-down data\u2026");
      return;
    }
    chart.setAttribute("viewBox", `0 0 ${CW} ${CH}`);
    const o = k * 600, V = DET.subarray(o, o + 100), U = DET.subarray(o + 100, o + 200);
    const R = [0, 1, 2, 3].map(s => DET.subarray(o + 200 + 100 * s, o + 300 + 100 * s));
    let lo = Infinity, hiV = -Infinity; for (let t = 0; t < 100; t++) { lo = Math.min(lo, V[t]); hiV = Math.max(hiV, V[t], U[t]); }
    const pad = Math.max(0.04 * hiV, 1); lo = Math.max(0, lo - pad); hiV += pad;
    const x = t => P.l + (CW - P.l - P.r) * t / 99, y = v => P.t + (CH - P.t - P.b) * (1 - (v - lo) / (hiV - lo));
    mk(chart, "defs", {}).innerHTML = `<clipPath id="map-clip"><rect x="${P.l}" y="${P.t}" width="${CW - P.l - P.r}" height="${CH - P.t - P.b}"/></clipPath>`;
    const ax = mk(chart, "g", {});
    mk(ax, "line", { x1: P.l, y1: CH - P.b, x2: CW - P.r, y2: CH - P.b, stroke: "#999" });
    mk(ax, "line", { x1: P.l, y1: P.t, x2: P.l, y2: CH - P.b, stroke: "#999" });
    [1, 25, 50, 75, 100].forEach(r => { mk(ax, "line", { x1: x(r - 1), y1: CH - P.b, x2: x(r - 1), y2: CH - P.b + 4, stroke: "#999" }); mk(ax, "text", { x: x(r - 1), y: CH - P.b + 17, "text-anchor": "middle", class: "tick" }, r); });
    mk(ax, "text", { x: (P.l + CW - P.r) / 2, y: CH - 4, "text-anchor": "middle", class: "tick" }, "hour, by load rank");
    const step = niceStep((hiV - lo) / 4);
    for (let v = Math.ceil(lo / step) * step; v <= hiV; v += step) { mk(ax, "line", { x1: P.l - 4, y1: y(v), x2: P.l, y2: y(v), stroke: "#999" }); mk(ax, "text", { x: P.l - 7, y: y(v) + 4, "text-anchor": "end", class: "tick" }, fmt(v, step < 1 ? 1 : 0)); }
    mk(ax, "text", { x: 12, y: (P.t + CH - P.b) / 2, transform: `rotate(-90 12 ${(P.t + CH - P.b) / 2})`, "text-anchor": "middle", class: "tick" }, "MW");
    const j = M.map_hours[hi];
    mk(chart, "line", { x1: x(j), y1: P.t, x2: x(j), y2: CH - P.b, stroke: "#bbb", "stroke-dasharray": "3 3" });
    const g = mk(chart, "g", { "clip-path": "url(#map-clip)" });
    const path = A => "M" + Array.from(A, (v, t) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join("L");
    R.forEach(r => mk(g, "path", { d: path(r), fill: "none", stroke: C.dark, "stroke-opacity": 0.45, "stroke-width": 1, "stroke-dasharray": "4 3" }));
    mk(g, "path", { d: path(V), fill: "none", stroke: C.V, "stroke-width": 3.2 });
    mk(g, "path", { d: path(U), fill: "none", stroke: C.orange, "stroke-width": 1.8 });
    const hs = DJ.hours_solved[k].filter(t => t >= 0);
    hs.forEach(t => mk(chart, "circle", { cx: x(t), cy: y(V[t]), r: 4.2, fill: C.dark }));
    DJ.sentinel_hours[k].forEach(t => mk(chart, "rect", { x: x(t) - 4, y: y(V[t]) - 4, width: 8, height: 8, fill: "#fff", stroke: C.red, "stroke-width": 1.6 }));
    let within = 0, worst = 0;
    for (let t = 0; t < 100; t++) { const e = Math.max(U[t] / Math.max(V[t], 1e-6) - 1, 0); if (e <= M.tau) within++; worst = Math.max(worst, e); }
    const rt = DJ.runtime[k].filter(v => v !== null), tot = rt.reduce((a, b) => a + b, 0);
    $("map-detail-t").innerHTML = `Bus in group ${k + 1} of ${M.detail_n.toLocaleString("en-US")}: <b>${within}</b> of 100 hours within \u03c4, worst error ${fmt(100 * worst, 2)}%; ` +
      `${hs.length} solves at load ranks ${hs.map(t => t + 1).join(", ")} (${fmt(1000 * tot, 0)} ms in total).`;
  }
  function niceStep(s) { const p = 10 ** Math.floor(Math.log10(s)), f = s / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }

  // ---------- interaction
  function nearest(ev) {
    const b = canvas.getBoundingClientRect(), mx = ev.clientX - b.left, my = ev.clientY - b.top;
    let best = -1, bd = 22 * 22;
    for (const i of detRow.keys()) { const d = (px(i) - mx) ** 2 + (py(i) - my) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  }
  async function loadDetail() {
    if (DET) return;
    const [b, j] = await Promise.all([fetch("data/detail.bin").then(r => r.arrayBuffer()), fetch("data/detail.json").then(r => r.json())]);
    DET = new Float32Array(b); DJ = j;
  }
  function bind() {
    let drag = null, moved = false;                    // drag to pan when zoomed in; a click without a drag selects a bus
    canvas.addEventListener("pointerdown", ev => { if (zm > 1) { drag = [ev.clientX, ev.clientY, ox, oy]; moved = false; canvas.setPointerCapture(ev.pointerId); } });
    canvas.addEventListener("pointermove", ev => {
      if (drag) {
        const dx = ev.clientX - drag[0], dy = ev.clientY - drag[1];
        if (moved || dx * dx + dy * dy > 16) { moved = true; ox = drag[2] + dx; oy = drag[3] + dy; clampView(); base = null; hov = -1; canvas.style.cursor = "grabbing"; draw(); return; }
      }
      const i = nearest(ev); if (i !== hov) { hov = i; draw(); }
    });
    canvas.addEventListener("pointerup", () => { drag = null; canvas.style.cursor = ""; });
    canvas.addEventListener("mouseleave", () => { hov = -1; draw(); });
    canvas.addEventListener("click", async ev => { if (moved) { moved = false; return; } const i = nearest(ev); if (i < 0) return; sel = i; draw(); detail(); await loadDetail(); detail(); });
    $("map-zin").addEventListener("click", () => zoomBy(2));
    $("map-zout").addEventListener("click", () => zoomBy(0.5));
    $("map-zreset").addEventListener("click", () => { zm = 1; ox = oy = 0; zoomBy(1); });
    $("map-hour").addEventListener("input", e => { hi = +e.target.value; readout(); draw(); detail(); });
    root.querySelectorAll("#map-mode button").forEach(b => b.addEventListener("click", () => {
      mode = b.dataset.m; root.querySelectorAll("#map-mode button").forEach(x => x.classList.toggle("on", x === b)); legend(); draw();
    }));
    let t = null; window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { resize(); draw(); }, 120); });
  }

  async function init() {
    const get = f => fetch("data/" + f).then(r => { if (!r.ok) throw new Error(f); return r; });
    const [m, xy, ln, v, s, dj, st] = await Promise.all([get("meta.json").then(r => r.json()), get("map_xy.bin").then(r => r.arrayBuffer()),
      get("map_lines.bin").then(r => r.arrayBuffer()), get("map_val.bin").then(r => r.arrayBuffer()), get("map_stat.bin").then(r => r.arrayBuffer()),
      get("detail.json").then(r => r.json()), get("map_states.json").then(r => r.json())]);
    M = m; ST = st; XY = new Uint16Array(xy); LN = new Uint16Array(ln); VAL = new Uint8Array(v); STAT = new Uint8Array(s); nb = M.n_bus; H = M.map_hours.length;
    DJ = dj; DJ.rows.forEach((r, k) => detRow.set(r, k));
    $("map-hour").max = H - 1; $("map-hour").value = hi;
    resize(); bind(); legend(); readout(); draw();
    sel = DJ.rows[305];                                // default: a bus whose scan has visible gaps (71 of 100 hours within tau)
    draw(); detail(); await loadDetail(); detail();
  }
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); init().catch(e => { out.textContent = "Could not load the map data (" + e.message + ")."; }); } }, { rootMargin: "400px" });
  io.observe(root);
})();
