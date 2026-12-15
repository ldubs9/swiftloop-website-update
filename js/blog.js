/* SwiftLoop Journal — the listing: featured entry, topic filters, search,
   and a grid that loads a page at a time.

   The list comes from /journal/articles.json, which scripts/prerender.mjs
   writes from the markdown and which holds live entries only. If that file
   cannot be read, the Supabase table is asked instead. */
(function () {
  "use strict";

  var hasGSAP = typeof gsap !== "undefined";
  var hasST = hasGSAP && typeof ScrollTrigger !== "undefined";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var motion = hasST && !reduceMotion;

  var grid = document.getElementById("jrGrid");
  var featuredWrap = document.getElementById("jrFeatured");
  var filtersWrap = document.getElementById("jrFilters");
  var searchInput = document.getElementById("jrSearch");
  var countEl = document.getElementById("jrCount");
  var footCount = document.getElementById("jrFootCount");
  var moreBtn = document.getElementById("jrMore");
  if (!grid) return;

  var PAGE = 12;
  var ALL = [];      // every live entry, newest first
  var REST = [];     // everything but the featured entry
  var matches = [];  // REST after the topic filter and the search
  var shown = 0;
  var activeCat = "all";
  var query = "";

  /* ---------- helpers ---------- */
  function fmtDate(iso) {
    try {
      return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dubai" }).format(new Date(iso));
    } catch (e) {
      return "";
    }
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function metaRow(a) {
    return (
      '<span class="cat">' + esc(a.category) + "</span>" +
      '<i class="dot"></i><span>' + fmtDate(a.published_at) + "</span>" +
      (a.read_time ? '<i class="dot"></i><span>' + esc(a.read_time) + "</span>" : "")
    );
  }

  function stateBlock(title, html) {
    grid.innerHTML = '<div class="jr-state"><h3>' + esc(title) + "</h3>" + (html || "") + "</div>";
    if (moreBtn) moreBtn.hidden = true;
  }

  function refresh() {
    if (window.slQueueRefresh) window.slQueueRefresh(80);
  }

  /* ---------- render ---------- */
  function renderFeatured(a) {
    if (!a || !featuredWrap) return;
    var el = document.createElement("a");
    el.className = "jr-featured-card";
    el.href = "/journal/" + a.slug;
    el.innerHTML =
      '<div class="jr-featured-media">' +
        '<span class="jr-featured-flag">Latest</span>' +
        (a.image ? '<img src="' + esc(a.image) + '" alt="' + esc(a.image_alt || a.title) + '" loading="eager" />' : "") +
      "</div>" +
      '<div class="jr-featured-body">' +
        '<div class="jr-meta">' + metaRow(a) + "</div>" +
        "<h2>" + esc(a.title) + "</h2>" +
        "<p>" + esc(a.description) + "</p>" +
        '<span class="btn btn--ghost">Read the entry <span class="arrow">→</span></span>' +
      "</div>";
    featuredWrap.innerHTML = "";
    featuredWrap.appendChild(el);
    if (motion) {
      gsap.from(el, { opacity: 0, y: 40, duration: 0.9, ease: "power3.out" });
      var img = el.querySelector("img");
      if (img) {
        gsap.fromTo(img, { yPercent: -5 }, {
          yPercent: 5, ease: "none",
          scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true },
        });
      }
    }
  }

  function cardMarkup(a, i) {
    return (
      '<a class="jr-card" href="/journal/' + esc(a.slug) + '">' +
        '<div class="jr-card-media">' +
          '<span class="jr-card-index">' + pad(i + 1) + " / " + matches.length + "</span>" +
          (a.image ? '<img src="' + esc(a.image) + '" alt="' + esc(a.image_alt || a.title) + '" loading="lazy" decoding="async" />' : "") +
        "</div>" +
        '<div class="jr-card-body">' +
          '<div class="jr-meta">' + metaRow(a) + "</div>" +
          "<h3>" + esc(a.title) + "</h3>" +
          "<p>" + esc(a.description) + "</p>" +
        "</div>" +
      "</a>"
    );
  }

  function reveal(cards) {
    if (!motion || !cards.length) return;
    gsap.set(cards, { opacity: 0, y: 32 });
    ScrollTrigger.batch(cards, {
      start: "top 94%",
      once: true,
      onEnter: function (batch) {
        gsap.to(batch, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out", stagger: 0.06, overwrite: true });
      },
    });
  }

  function paintCount() {
    if (footCount) {
      footCount.innerHTML = matches.length
        ? "Showing <b>" + shown + "</b> of " + matches.length + (matches.length === 1 ? " entry" : " entries")
        : "";
    }
    if (moreBtn) {
      var left = matches.length - shown;
      moreBtn.hidden = left <= 0;
      if (left > 0) moreBtn.querySelector("[data-more-count]").textContent = Math.min(PAGE, left);
    }
  }

  // draw the first page of the current matches
  function renderGrid() {
    if (!matches.length) {
      shown = 0;
      grid.innerHTML = '<div class="jr-state jr-empty"><h3>Nothing here yet</h3><p>No entries match that. Try another topic or clear the search.</p></div>';
      paintCount();
      refresh();
      return;
    }
    shown = Math.min(PAGE, matches.length);
    grid.innerHTML = matches.slice(0, shown).map(cardMarkup).join("");
    reveal(grid.querySelectorAll(".jr-card"));
    paintCount();
    refresh();
  }

  function loadMore() {
    var from = shown;
    shown = Math.min(shown + PAGE, matches.length);
    var holder = document.createElement("div");
    holder.innerHTML = matches.slice(from, shown).map(function (a, i) { return cardMarkup(a, from + i); }).join("");
    var added = Array.prototype.slice.call(holder.children);
    added.forEach(function (c) { grid.appendChild(c); });
    reveal(added);
    paintCount();
    refresh();
    // keyboard users continue from the first entry that was added
    if (added[0] && document.activeElement === moreBtn) added[0].focus({ preventScroll: true });
  }

  function applyFilter() {
    var q = query;
    matches = REST.filter(function (a) {
      if (activeCat !== "all" && a.category !== activeCat) return false;
      return !q || a._search.indexOf(q) !== -1;
    });
    renderGrid();
  }

  function buildFilters() {
    if (!filtersWrap) return;
    var counts = {};
    REST.forEach(function (a) { counts[a.category] = (counts[a.category] || 0) + 1; });
    var cats = Object.keys(counts).sort();
    var html = '<button type="button" class="filter-btn is-active" data-filter="all" aria-pressed="true">All<sup>' + REST.length + "</sup></button>";
    cats.forEach(function (c) {
      html += '<button type="button" class="filter-btn" data-filter="' + esc(c) + '" aria-pressed="false">' + esc(c) + "<sup>" + counts[c] + "</sup></button>";
    });
    filtersWrap.innerHTML = html;
    filtersWrap.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".filter-btn") : null;
      if (!btn) return;
      filtersWrap.querySelectorAll(".filter-btn").forEach(function (b) {
        b.classList.toggle("is-active", b === btn);
        b.setAttribute("aria-pressed", String(b === btn));
      });
      activeCat = btn.getAttribute("data-filter");
      applyFilter();
    });
  }

  function countUp(n) {
    if (!countEl) return;
    if (!hasGSAP || reduceMotion) { countEl.textContent = n; return; }
    var obj = { v: 0 };
    gsap.to(obj, { v: n, duration: 1.4, ease: "power2.out", onUpdate: function () { countEl.textContent = Math.round(obj.v); } });
  }

  /* ---------- search ---------- */
  if (searchInput) {
    var t;
    searchInput.addEventListener("input", function () {
      clearTimeout(t);
      t = setTimeout(function () { query = searchInput.value.trim().toLowerCase(); applyFilter(); }, 140);
    });
  }
  if (moreBtn) moreBtn.addEventListener("click", loadMore);

  /* ---------- load ---------- */
  function start(rows) {
    var now = Date.now();
    // the file only ever holds live entries; the date check is a second lock
    ALL = (rows || []).filter(function (a) { return a && a.slug && new Date(a.published_at).getTime() <= now; });
    ALL.sort(function (a, b) { return a.published_at < b.published_at ? 1 : a.published_at > b.published_at ? -1 : 0; });
    if (!ALL.length) { stateBlock("No entries yet", "<p>The first entries are on their way.</p>"); return; }
    ALL.forEach(function (a) {
      a._search = (a.title + " " + a.description + " " + a.category + " " + (a.keywords || []).join(" ")).toLowerCase();
    });

    countUp(ALL.length);
    renderFeatured(ALL[0]);
    REST = ALL.slice(1);
    buildFilters();
    applyFilter();
  }

  function script(src) {
    return new Promise(function (resolve, reject) {
      var el = document.createElement("script");
      el.src = src;
      el.onload = resolve;
      el.onerror = function () { reject(new Error("The journal list could not be loaded.")); };
      document.head.appendChild(el);
    });
  }

  // the fallback: nothing of it is downloaded unless the list file is missing
  function fromSupabase() {
    return script("/js/supabase-config.js")
      .then(function () { return script("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"); })
      .then(function () {
        var cfg = window.SUPABASE_CONFIG || {};
        if (!cfg.url || !cfg.anonKey || cfg.url.indexOf("YOUR-") !== -1 || typeof supabase === "undefined") {
          throw new Error("The journal list could not be loaded.");
        }
        return supabase.createClient(cfg.url, cfg.anonKey)
          .from("swiftloop_articles")
          .select("slug,title,description,category,keywords,read_time,image,image_alt,published_at")
          .eq("published", true)
          .lte("published_at", new Date().toISOString())
          .order("published_at", { ascending: false });
      })
      .then(function (res) {
        if (res.error) throw new Error(res.error.message);
        return res.data || [];
      });
  }

  fetch("/journal/articles.json", { credentials: "same-origin" })
    .then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    })
    .catch(fromSupabase)
    .then(start)
    .catch(function (err) {
      // the entries written into the page stay as they are; only say so if
      // there are none to fall back on
      if (!grid.querySelector(".jr-card")) {
        stateBlock("Couldn't load the journal", "<p>" + esc(err && err.message ? err.message : String(err)) + "</p>");
      }
    });
})();
