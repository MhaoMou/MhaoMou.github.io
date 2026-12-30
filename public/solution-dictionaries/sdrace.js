// "One pass over a group": group.json is one group of the Eastern high-load sweep (50 buses x 100 hours, a group of median
// accuracy; exported by fast_benchmark/export_page.py), in the order of Algorithm 1. Pass 1, bus by bus: chained anchor at load rank 1, then three disagreement-
// selected solves. Pass 2, hour by hour: the hour's sentinels, then the scan. Solve times are measured (the run
// itself solved each sentinel right after its bus's dictionary). Colors: scan error against the exact value. Baselines:
// this group's measured time in the exact sweep with the same solver, spread evenly; Gurobi's warm sweep at 12.4 s per query.
(function () {
  "use strict";
  const root = document.getElementById("race-demo");
  if (!root) return;
  const C = { dark: "#1F4E79", light: "#BDD7EE", red: "#C0392B", redL: "#F4D6D2", orange: "#E69F00", empty: "#f2f2f2", muted: "#4a4a4a" };
  const $ = id => document.getElementById(id);
  const fmt = (x, d = 1) => x.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
  const TAU = 1e-3, GUROBI = 12.4;
  let EXACT = 0;                                     // seconds per query of the exact sweep with the same solver
  const canvas = $("race-canvas");
  let G = null, events = [], T_END = 0, t = 0, playing = false, last = 0, nb = 50, NH = 100;

  // Replay position p in [0, 1]: pass 1 on [0, P1], linear in CPU time; pass 2 on [P1, P2], hour by hour (hours with a
  // sentinel of this group get more of it); then the baselines alone, linear in CPU time.
  const P1 = 0.55, P2 = 0.85, SCAN = 0;   // reading the smallest stored ratio is not charged
  let p = 0, T1 = 0, T_MAX = 0, cols = [];
  function build() {
    EXACT = G.exact_cpu_s / (nb * NH);
    for (let b = 0; b < nb; b++) for (let s = 0; s < 4; s++) {
      const rt = G.runtime[b][s]; events.push({ t0: T1, t1: T1 + rt, b, h: G.hours[b][s], kind: "solve", s }); T1 += rt;
    }
    const sentOf = Array.from({ length: NH }, () => []);
    G.sent_solves.forEach(([b, h, rt]) => sentOf[h].push([b, rt]));
    let clock = T1, w = 0;
    for (let h = 0; h < NH; h++) {
      const c = { t0: clock, w0: w, sent: sentOf[h] };
      for (const [b, rt] of sentOf[h]) { events.push({ t0: clock, t1: clock + rt, b, h, kind: "sent" }); clock += rt; }
      c.ts = clock; clock += nb * SCAN; c.t1 = clock; w += sentOf[h].length ? 6 : 1; c.w1 = w; cols.push(c);
    }
    cols.forEach(c => { c.p0 = P1 + (P2 - P1) * c.w0 / w; c.p1 = P1 + (P2 - P1) * c.w1 / w; });
    T_END = clock; T_MAX = NH * nb * EXACT;
  }

  // state at position p: CPU time, stored columns per bus, hours scanned, sentinels done, current event, current hour
  function state(p) {
    const k = new Array(nb).fill(0), sent = new Set(); let cur = null, scanned = 0, hour = -1;
    if (p < P1) t = T1 * p / P1;
    else if (p < P2) {
      hour = cols.findIndex(c => p < c.p1); if (hour < 0) hour = NH - 1;
      const c = cols[hour], f = Math.max(0, (p - c.p0) / (c.p1 - c.p0));
      scanned = hour; t = c.sent.length ? c.t0 + (c.ts - c.t0) * Math.min(1, f / 0.8) : c.t0;
      if (c.sent.length && f < 0.8) cur = { b: c.sent[Math.floor(f / 0.8 * c.sent.length)][0], h: hour, kind: "sent" };
    } else { t = T_END + (T_MAX - T_END) * (p - P2) / (1 - P2); scanned = NH; }
    for (const e of events) {
      if (e.kind === "solve") { if (p >= P1 || e.t1 <= t) k[e.b] = e.s + 1; else if (e.t0 <= t) cur = e; }
      else if (p >= P1 && (e.h < scanned || (e.h === hour && !cur))) sent.add(e.b * NH + e.h);
    }
    return { k, sent, cur, scanned, hour };
  }
  function err(b, h, k) {
    let u = Infinity; for (let s = 0; s < k; s++) u = Math.min(u, G.R[b][s][h]);
    return Math.max(u / Math.max(G.V[b][h], 1e-6) - 1, 0);
  }

  // ---------- grid
  let W = 0, cell = 8, dpr = 1;
  const PL = 34, PT = 6, PB = 30;
  function resize() {
    W = canvas.parentElement.clientWidth; dpr = window.devicePixelRatio || 1;
    cell = (W - PL - 12) / NH;
    const h = PT + nb * cell + PB;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(h * dpr); canvas.style.height = h + "px";
  }
  function drawGrid(S) {
    const g = canvas.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, canvas.height / dpr);
    const gap = cell > 6 ? 1 : 0.5;
    const solvedAt = new Map();
    events.forEach(e => { if (e.kind === "solve" && e.s < S.k[e.b]) solvedAt.set(e.b * NH + e.h, 1); });
    for (let b = 0; b < nb; b++) for (let h = 0; h < NH; h++) {
      const x = PL + h * cell, y = PT + b * cell, key = b * NH + h;
      let col = C.empty;
      if (solvedAt.has(key)) col = C.dark;
      else if (h < S.scanned) { const e = err(b, h, S.k[b]); col = e <= TAU ? C.light : e <= 1e-2 ? C.orange : C.red; }
      g.fillStyle = col; g.fillRect(x, y, cell - gap, cell - gap);
      if (S.sent.has(key) && !solvedAt.has(key)) { g.strokeStyle = C.dark; g.lineWidth = 1.5; g.strokeRect(x + 0.75, y + 0.75, cell - gap - 1.5, cell - gap - 1.5); }
    }
    if (S.hour >= 0) { g.strokeStyle = C.dark; g.lineWidth = 1.5; g.strokeRect(PL + S.hour * cell - 1.5, PT - 2, cell + 2, nb * cell + 3); }
    if (S.cur) {
      const x = PL + S.cur.h * cell, y = PT + S.cur.b * cell, pulse = 0.5 + 0.5 * Math.sin(performance.now() / 120);
      g.strokeStyle = S.cur.kind === "sent" ? C.red : C.orange; g.lineWidth = 2 + pulse;
      g.strokeRect(x - 2, y - 2, cell + 3, cell + 3);
    }
    g.fillStyle = C.muted; g.font = "12px 'Latin Modern Roman', Georgia, serif"; g.textAlign = "center";
    [1, 25, 50, 75, 100].forEach(r => g.fillText(r, PL + (r - 0.5) * cell, PT + nb * cell + 14));
    g.fillText("hour, by load rank", PL + NH * cell / 2, PT + nb * cell + 27);
    g.textAlign = "right"; [1, 25, 50].forEach(b => g.fillText(b, PL - 6, PT + (b - 0.5) * cell + 4));
    g.save(); g.translate(10, PT + nb * cell / 2); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.fillText("bus", 0, 0); g.restore();
  }

  // ---------- counters
  function sentText(h) {
    const a = cols[h].sent, names = a.map(([b]) => b + 1).join(", ").replace(/, (\d+)$/, " and $1"), known = a.every(([b]) => G.hours[b].includes(h));
    return (a.length > 1 ? `buses ${names} are among` : `bus ${names} is one of`) + ` the hour's 400 sentinels, ${known ? "already solved in pass 1" : "solved exactly"}`;
  }
  const hm = s => s < 120 ? `${fmt(s, 1)} s` : s < 3600 ? `${fmt(s / 60, 0)} min` : `${fmt(s / 3600, 1)} h`;
  function bars(S) {
    const Q = nb * NH;
    const nsol = S.k.reduce((a, v) => a + v, 0);
    let ans = 0, within = 0;                             // answered: exact solves, then every bus of a scanned hour
    for (let b = 0; b < nb; b++) for (let h = 0; h < NH; h++) {
      if (h < S.scanned) { ans++; if (err(b, h, 4) <= TAU) within++; }
      else if (G.hours[b].indexOf(h) >= 0 && G.hours[b].indexOf(h) < S.k[b] || S.sent.has(b * NH + h)) { ans++; within++; }
    }
    const exact = Math.min(Q, Math.floor(t / EXACT + 1e-6)), gur = Math.min(Q, Math.floor(t / GUROBI));
    const row = (name, cls, a, w, note) => `<div class="rc-row ${cls}"><span class="rc-name">${name}</span><span class="rc-track">` +
      (w !== null ? `<span class="rc-bar exact" style="width:${(100 * w / Q).toFixed(2)}%"></span><span class="rc-bar approx" style="width:${(100 * (a - w) / Q).toFixed(2)}%"></span>` :
        `<span class="rc-bar exact" style="width:${(100 * a / Q).toFixed(2)}%"></span>`) +
      `</span><span class="rc-num">${a.toLocaleString("en-US")}</span><span class="rc-note">${note}</span></div>`;
    const done = p >= P2;
    $("race-bars").innerHTML = `<div class="rc-row rc-head"><span></span><span>queries answered of ${Q.toLocaleString("en-US")}</span><span></span><span></span></div>` +
      row("Ours", "ours", ans, within, done ? `done at ${hm(T_END)}` : p < P1 ? `${S.k.filter(v => v === 4).length} of 50 buses built` : `${S.scanned} of 100 hours scanned`) +
      row("Exact sweep", "", exact, null, exact >= Q ? `done at ${hm(Q * EXACT)}` : `needs ${hm(Q * EXACT)}`) +
      row("Gurobi, warm", "", gur, null, `needs ${hm(Q * GUROBI)}`);
    $("race-clock").textContent = "CPU time " + hm(t);
    $("race-phase").innerHTML = done ? "<b>Done.</b> The exact sweeps keep solving." : p < P1 ? "<b>Pass 1:</b> build the dictionaries, bus by bus" : "<b>Pass 2:</b> sentinels and scan, hour by hour";
    const c = S.cur;
    $("race-readout").innerHTML = done
      ? `Ours answered all 5,000 queries with ${events.filter(e => e.t1 > e.t0).length} exact solves in <b>${hm(T_END)}</b> of CPU time; <b>${(100 * within / Q).toFixed(1)}%</b> of the upper bounds are within \u03c4. ` +
        `By then the exact sweep with the same solver had answered <b>${Math.floor(T_END / EXACT).toLocaleString("en-US")}</b>; it needs ${fmt(Q * EXACT / T_END, 1)}\u00d7 longer for all of them.`
      : p < P1 ? (c ? `Bus ${c.b + 1}, solve ${c.s + 1} of 4: ${c.s === 0 ? `the anchor hour, ${c.b === 0 ? "cold" : "warm from the previous bus's anchor"}` : `load rank ${c.h + 1}, where its stored columns disagree most`}. ${nsol} exact solves so far.` : `${nsol} exact solves so far.`)
      : `Hour of load rank ${S.hour + 1}: ${cols[S.hour].sent.length ? `${sentText(S.hour)}; then the scan` : "none of the hour's 400 sentinels is in this group; the scan"} answers the other buses from their stored ratios.`;
  }

  function render() { const S = state(p); drawGrid(S); bars(S); $("race-t").value = p; }
  function frame(now) {
    if (!playing) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    p = Math.min(1, p + dt * (p < P1 ? P1 / 18 : p < P2 ? (P2 - P1) / 12 : (1 - P2) / 4));   // 18 s, 12 s, 4 s
    if (p >= 1) setPlay(false);
    render();
    if (playing) requestAnimationFrame(frame);
  }
  function setPlay(on) {
    playing = on; $("race-play").innerHTML = on ? '<i class="fa-solid fa-pause" aria-hidden="true"></i> Pause' : '<i class="fa-solid fa-play" aria-hidden="true"></i> Play';
    if (on) { last = performance.now(); requestAnimationFrame(frame); }
  }
  async function init() {
    G = await fetch("data/group.json").then(r => r.json());
    build(); resize(); render();
    $("race-play").addEventListener("click", () => { if (!playing && p >= 1) p = 0; setPlay(!playing); });
    $("race-reset").addEventListener("click", () => { setPlay(false); p = 0; render(); });
    $("race-end").addEventListener("click", () => { setPlay(false); p = P2; render(); });
    $("race-t").addEventListener("input", e => { setPlay(false); p = +e.target.value; render(); });
    let rt = null; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { resize(); render(); }, 120); });
  }
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); init(); } }, { rootMargin: "300px" });
  io.observe(root);
})();
