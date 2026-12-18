// Closed loop over time: 16 coupled robots, 100 episodes x 5 training seeds (robots/temporal_v3n16.json, from
// experiments/robots/temporal_swarm.py). Curves are means over seeds, shaded by the seed range; the cursor follows the
// race above (its episodes are from seed 0).
(function () {
  "use strict";
  const root = document.getElementById("temporal-demo");
  if (!root) return;
  const C = { ink: "#1E1B3A", ours: "#D61F69", edge: "#1C8FB0", vtx: "#E26A12", gray: "#7A7490", grayL: "#F0EEF4", line: "#dcd9e4" };
  const STYLE = { "truth": [C.ink, "4 3"], "LiftEM[K=5]": [C.ours, ""], "Tobit(K=5)": [C.edge, ""], "FM+project": [C.vtx, ""] };
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const mk = (parent, tag, at, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in at) e.setAttribute(k, at[k]);
    if (text !== undefined) e.textContent = text;
    parent.appendChild(e);
    return e;
  };
  const W = 300, H = 190, L = 34, R = 8, T = 8, B = 30;
  let D = null, cursors = [];

  function axes(svg, xmax, ymax, xt, yt, xlab, ylog) {
    const x = v => L + (W - L - R) * v / xmax;
    const y = ylog ? v => T + (H - T - B) * (Math.log10(Math.max(v, 1e-3)) / -3) : v => H - B - (H - T - B) * v / ymax;
    yt.forEach(v => {
      mk(svg, "line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: C.grayL });
      mk(svg, "text", { x: L - 4, y: y(v) + 4, "text-anchor": "end", class: "race-tick" }, ylog ? (v === 1 ? "1" : v === 0.1 ? "0.1" : v === 0.01 ? "0.01" : "0.001") : String(v));
    });
    xt.forEach(v => mk(svg, "text", { x: x(v), y: H - B + 14, "text-anchor": "middle", class: "race-tick" }, String(v)));
    mk(svg, "line", { x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: C.ink, "stroke-width": 1 });
    mk(svg, "line", { x1: L, x2: L, y1: T, y2: H - B, stroke: C.ink, "stroke-width": 1 });
    mk(svg, "text", { x: (L + W - R) / 2, y: H - 3, "text-anchor": "middle", class: "race-tick" }, xlab);
    return { x, y };
  }
  function curves(svg, f, ymax, yt) {
    const n = D.methods[0][f].mean.length, xmax = (n - 1) * D.dt;
    const { x, y } = axes(svg, xmax, ymax, [0, 4, 8, 12, 16], yt, "time (s)");
    D.methods.forEach(m => {
      const [col, dash] = STYLE[m.key], c = m[f];
      const pt = (v, s) => `${x(s * D.dt).toFixed(1)},${y(v).toFixed(1)}`;
      if (m.key !== "truth") mk(svg, "polygon", { points: c.hi.map(pt).join(" ") + " " + c.lo.map(pt).reverse().join(" "), fill: col, "fill-opacity": 0.18 });
      mk(svg, "polyline", { points: c.mean.map(pt).join(" "), fill: "none", stroke: col, "stroke-width": 1.6, "stroke-dasharray": dash });
    });
    const cur = mk(svg, "line", { x1: L, x2: L, y1: T, y2: H - B, stroke: C.gray, "stroke-width": 1, "stroke-dasharray": "2 2", opacity: 0 });
    cursors.push({ cur, x });
  }
  function ccdf(svg) {
    const xmax = 4, { x, y } = axes(svg, xmax, 1, [0, 1, 2, 3, 4], [1, 0.1, 0.01, 0.001], "duration d (s)", true);
    D.methods.forEach(m => {
      const [col, dash] = STYLE[m.key], pts = [];
      m.dur_ccdf.forEach((v, k) => { const t = k * D.dt; if (t <= xmax) { pts.push(`${x(t).toFixed(1)},${y(v).toFixed(1)}`); if (k + 1 < m.dur_ccdf.length) pts.push(`${x(Math.min(xmax, t + D.dt)).toFixed(1)},${y(v).toFixed(1)}`); } });
      mk(svg, "polyline", { points: pts.join(" "), fill: "none", stroke: col, "stroke-width": 1.6, "stroke-dasharray": dash });
    });
  }
  function table() {
    const f2 = v => (v === null || v === undefined ? "&ndash;" : v.toFixed(2));
    const rows = D.methods.map(m => {
      const truth = m.key === "truth";
      return `<tr class="${m.key.startsWith("LiftEM") ? "ours" : truth ? "ref" : ""}"><td>${truth ? "True controller" : m.label}</td>` +
        `<td class="c">${truth ? "&ndash;" : f2(m.home_err) + " s"}</td><td class="c">${truth ? "&ndash;" : f2(m.pairs_err)}</td>` +
        `<td class="c">${truth ? "&ndash;" : f2(m.dur_w1) + " s"}</td><td class="c">${f2(m.dur_mean)} s</td><td class="c">${f2(m.onsets_per_pair_ep)}</td></tr>`;
    }).join("");
    $("temporal-summary").innerHTML = `<table><thead><tr><th>${D.episodes} episodes &times; ${D.seeds} seeds</th><th class="c">Robots-at-goal gap</th><th class="c">Contact-curve error</th><th class="c">Contact-duration gap (W<sub>1</sub>)</th><th class="c">Mean contact</th><th class="c">Contacts per pair and episode</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  async function init() {
    D = await (await fetch("robots/temporal_v3n16.json")).json();
    curves($("tp-home"), "home", 1, [0, 0.5, 1]);
    curves($("tp-pairs"), "pairs", 15, [0, 5, 10, 15]);
    ccdf($("tp-dur"));
    table();
  }
  document.addEventListener("liftflow:race-time", e => cursors.forEach(({ cur, x }) => {
    const xc = x(e.detail); cur.setAttribute("x1", xc); cur.setAttribute("x2", xc); cur.setAttribute("opacity", 1); }));
  init();
})();
