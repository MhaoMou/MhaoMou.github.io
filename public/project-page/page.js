// Shared behavior for the project pages: (1) table of contents, (2) citations, (3) copy buttons.
(function () {
  "use strict";
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  // (1) table of contents from the h2 headings inside <main>
  function buildToc() {
    const heads = Array.from(document.querySelectorAll("main h2"));
    if (heads.length < 3) return;
    heads.forEach(h => { if (!h.id && !(h.parentElement && h.parentElement.id)) h.id = slug(h.textContent); });
    const target = h => (h.parentElement && h.parentElement.tagName === "SECTION" && h.parentElement.id) ? h.parentElement.id : h.id;
    const nav = document.createElement("nav");
    nav.className = "toc"; nav.setAttribute("aria-label", "Contents");
    nav.innerHTML = '<p class="toc-title">Contents</p><ol>' +
      heads.map(h => `<li><a href="#${target(h)}">${h.textContent.trim()}</a></li>`).join("") + "</ol>";
    document.body.appendChild(nav);
    const btn = document.createElement("button");
    btn.className = "toc-btn"; btn.type = "button"; btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = '<i class="fa-solid fa-list-ul" aria-hidden="true"></i> Contents';
    document.body.appendChild(btn);
    btn.addEventListener("click", () => { const o = nav.classList.toggle("open"); btn.setAttribute("aria-expanded", String(o)); });
    nav.addEventListener("click", e => { if (e.target.tagName === "A") { nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); } });
    const links = Array.from(nav.querySelectorAll("a"));
    const header = document.querySelector(".title-block");
    function onScroll() {
      const past = !header || header.getBoundingClientRect().bottom < 0;
      nav.classList.toggle("show", past); btn.classList.toggle("show", past);
      if (!past) nav.classList.remove("open");
      let k = 0;
      heads.forEach((h, i) => { if (h.getBoundingClientRect().top < window.innerHeight * 0.3) k = i; });
      links.forEach((a, i) => a.classList.toggle("active", i === k && past));
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
  }

  // (2) citations: <cite data-key="a,b"></cite> in the text, <li data-key="a"> in <ol class="refs">
  function buildCitations() {
    const list = document.querySelector("ol.refs");
    const cites = Array.from(document.querySelectorAll("cite[data-key]"));
    if (!list || !cites.length) return;
    const items = {};
    Array.from(list.children).forEach(li => { items[li.dataset.key] = li; });
    const num = {}; let n = 0;
    cites.forEach(c => c.dataset.key.split(",").map(k => k.trim()).forEach(k => {
      if (!items[k]) { console.warn("missing reference", k); return; }
      if (!num[k]) num[k] = ++n;
    }));
    // reorder the list by first citation and drop entries that are never cited
    Object.keys(items).forEach(k => { if (!num[k]) items[k].remove(); });
    Object.keys(num).sort((a, b) => num[a] - num[b]).forEach(k => { items[k].id = "ref-" + k; list.appendChild(items[k]); });
    const card = document.createElement("div");
    card.className = "cite-card"; card.setAttribute("role", "tooltip");
    document.body.appendChild(card);
    let hideT = null;
    const show = (a, k) => {
      clearTimeout(hideT);
      card.innerHTML = `<span class="n">[${num[k]}]</span>${items[k].innerHTML}`;
      card.style.display = "block";
      const r = a.getBoundingClientRect(), w = card.offsetWidth;
      const left = Math.min(Math.max(8, r.left + window.scrollX - w / 2 + r.width / 2), window.scrollX + document.documentElement.clientWidth - w - 8);
      card.style.left = left + "px";
      card.style.top = (r.bottom + window.scrollY + 6) + "px";
    };
    const hide = () => { hideT = setTimeout(() => { card.style.display = "none"; }, 120); };
    card.addEventListener("mouseenter", () => clearTimeout(hideT));
    card.addEventListener("mouseleave", hide);
    cites.forEach(c => {
      const keys = c.dataset.key.split(",").map(k => k.trim()).filter(k => num[k]).sort((a, b) => num[a] - num[b]);
      const span = document.createElement("span");
      span.className = "cite-group";
      span.innerHTML = "[" + keys.map(k => `<a href="#ref-${k}" data-k="${k}">${num[k]}</a>`).join(", ") + "]";
      span.querySelectorAll("a").forEach(a => {
        a.addEventListener("mouseenter", () => show(a, a.dataset.k));
        a.addEventListener("focus", () => show(a, a.dataset.k));
        a.addEventListener("mouseleave", hide);
        a.addEventListener("blur", hide);
      });
      c.replaceWith(document.createTextNode("\u00a0"), span);
    });
  }

  // (3) copy buttons on <pre> blocks inside elements marked data-copy (or #bibtex)
  function buildCopy() {
    document.querySelectorAll("#bibtex pre, [data-copy] pre").forEach(pre => {
      const wrap = document.createElement("div");
      wrap.className = "copy-wrap";
      pre.parentNode.insertBefore(wrap, pre); wrap.appendChild(pre);
      const b = document.createElement("button");
      b.type = "button"; b.className = "copy-btn"; b.innerHTML = '<i class="fa-regular fa-copy" aria-hidden="true"></i> Copy';
      b.addEventListener("click", async () => {
        const text = pre.innerText.trim();
        try { await navigator.clipboard.writeText(text); }
        catch (e) { const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand("copy"); s.removeAllRanges(); }
        b.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> Copied';
        setTimeout(() => { b.innerHTML = '<i class="fa-regular fa-copy" aria-hidden="true"></i> Copy'; }, 1600);
      });
      wrap.appendChild(b);
    });
  }

  const init = () => { buildCitations(); buildToc(); buildCopy(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
