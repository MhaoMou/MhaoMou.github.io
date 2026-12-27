// "One pass over a group": group.json is one group of the Eastern full sweep (50 buses x 100 hours, the group of median
// accuracy). The sweep visits buses in order: chained anchor at load rank 1, then three disagreement-selected solves,
// then the bus's sentinel solves; measured runtimes (one thread). After its first solve, a bus's whole row is answered
// by the scan; the color is its error against the exact value. Baselines: mean seconds per query from the results
// table (warm sweep 12.4 s, cold dual simplex 131.5 s), so their progress is a projection.
(function () {
  "use strict";
  const root = document.getElementById("race-demo");
  if (!root) return;
  const C = { dark: "#1F4E79", light: "#BDD7EE", red: "#C0392B", redL: "#F4D6D2", orange: "#E69F00", empty: "#f2f2f2", muted: "#4a4a4a" };
  const $ = id => document.getElementById(id);
  const fmt = (x, d = 1) => x.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
  const TAU = 1e-3, WARM = 12.4, COLD = 131.5;
  const canvas = $("race-canvas");
  let G = null, events = [], T_END = 0, t = 0, playing = false, last = 0, nb = 50, NH = 100;

  function build() {
    // event list: {t0, t1, bus, hour, kind: 'solve'|'sent', s: column index}
    let clock = 0;
    const sentOf = Array.from({ length: nb }, () => []);
    G.sent_solves.forEach(([b, h, rt]) => sentOf[b].push([h, rt]));
    for (let b = 0; b < nb; b++) {
      for (let s = 0; s < 4; s++) { const rt = G.runtime[b][s]; events.push({ t0: clock, t1: clock + rt, b, h: G.hours[b][s], kind: "solve", s }); clock += rt; }
      for (const [h, rt] of sentOf[b]) { events.push({ t0: clock, t1: clock + rt, b, h, kind: "sent" }); clock += rt; }
    }
    T_END = clock;
    $("race-t").max = Math.ceil(NH * nb * WARM);
  }

  // state at time t: number of columns per bus, sentinel cells done, current event
  function state(t) {
    const k = new Array(nb).fill(0), sent = new Set(); let cur = null;
    for (const e of events) {
      if (e.t1 <= t) { if (e.kind === "solve") k[e.b] = e.s + 1; else sent.add(e.b * NH + e.h); }
      else if (e.t0 <= t) cur = e;
    }
    return { k, sent, cur };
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
    events.forEach(e => { if (e.kind === "solve" && e.t1 <= t) solvedAt.set(e.b * NH + e.h, 1); });
    for (let b = 0; b < nb; b++) for (let h = 0; h < NH; h++) {
      const x = PL + h * cell, y = PT + b * cell, key = b * NH + h;
      let col = C.empty;
      if (solvedAt.has(key)) col = C.dark;
      else if (S.k[b] > 0) { const e = err(b, h, S.k[b]); col = e <= TAU ? C.light : e <= 1e-2 ? C.orange : C.red; }
      g.fillStyle = col; g.fillRect(x, y, cell - gap, cell - gap);
      if (S.sent.has(key) && !solvedAt.has(key)) { g.strokeStyle = C.dark; g.lineWidth = 1.5; g.strokeRect(x + 0.75, y + 0.75, cell - gap - 1.5, cell - gap - 1.5); }
    }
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
  const hm = s => s < 3600 ? `${fmt(s / 60, 0)} min` : `${fmt(s / 3600, 1)} h`;
  function bars(S) {
    const Q = nb * NH;
    let ans = 0, within = 0;
    for (let b = 0; b < nb; b++) if (S.k[b] > 0) { ans += NH; for (let h = 0; h < NH; h++) if (err(b, h, S.k[b]) <= TAU) within++; }
    const warm = Math.min(Q, Math.floor(t / WARM)), cold = Math.min(Q, Math.floor(t / COLD));
    const row = (name, cls, a, w, note) => `<div class="rc-row ${cls}"><span class="rc-name">${name}</span><span class="rc-track">` +
      (w !== null ? `<span class="rc-bar exact" style="width:${(100 * w / Q).toFixed(2)}%"></span><span class="rc-bar approx" style="width:${(100 * (a - w) / Q).toFixed(2)}%"></span>` :
        `<span class="rc-bar exact" style="width:${(100 * a / Q).toFixed(2)}%"></span>`) +
      `</span><span class="rc-num">${a.toLocaleString("en-US")}</span><span class="rc-note">${note}</span></div>`;
    const done = t >= T_END;
    $("race-bars").innerHTML = `<div class="rc-row rc-head"><span></span><span>queries answered of ${Q.toLocaleString("en-US")}</span><span></span><span></span></div>` +
      row("Ours", "ours", ans, within, done ? `done at ${hm(T_END)}` : `${S.k.filter(v => v > 0).length} of 50 buses`) +
      row("Warm sweep", "", warm, null, warm >= Q ? `done at ${hm(Q * WARM)}` : `needs ${hm(Q * WARM)}`) +
      row("Cold solves", "", cold, null, `needs ${hm(Q * COLD)}`);
    $("race-clock").textContent = "CPU time " + hm(t);
    const nsol = events.filter(e => e.t1 <= t).length;
    $("race-readout").innerHTML = done
      ? `Ours answered all 5,000 queries with ${events.length} exact solves in <b>${hm(T_END)}</b> of CPU time; <b>${(100 * within / Q).toFixed(1)}%</b> of the upper bounds are within \u03c4. ` +
        `At this time the warm sweep has answered <b>${warm.toLocaleString("en-US")}</b> exactly and needs ${fmt(Q * WARM / T_END, 1)}\u00d7 longer for all of them.`
      : `${nsol} exact solves so far; the scan answers every other query of a bus in ${fmt(0.35 * NH, 0)} ms once the bus has a column.`;
  }

  function render() { const S = state(t); drawGrid(S); bars(S); $("race-t").value = t; }
  function frame(now) {
    if (!playing) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const rate = t < T_END ? T_END / 16 : T_END / 4;       // ours in ~16 s, then faster toward the warm sweep's end
    t = Math.min(+$("race-t").max, t + rate * dt);
    if (t >= +$("race-t").max) setPlay(false);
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
    $("race-play").addEventListener("click", () => { if (!playing && t >= +$("race-t").max) t = 0; setPlay(!playing); });
    $("race-reset").addEventListener("click", () => { setPlay(false); t = 0; render(); });
    $("race-end").addEventListener("click", () => { setPlay(false); t = T_END; render(); });
    $("race-t").addEventListener("input", e => { setPlay(false); t = +e.target.value; render(); });
    let rt = null; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { resize(); render(); }, 120); });
  }
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); init(); } }, { rootMargin: "300px" });
  io.observe(root);
})();
