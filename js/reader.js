/* SwiftLoop — reading pages (journal entries, the knowledge base):
   the progress line, the contents rail and the figure's drift.

   Everything here is an addition to a page that already reads in full
   without it. `window.slReader()` runs it again, for the entry that
   js/article.js fills in after the page has loaded. */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var bar = document.getElementById("readProgress");
  var headings = [];
  var links = [];
  var meter = null;
  var body = null;
  var queued = false;

  function slug(text) {
    return text.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "section";
  }

  function paint() {
    queued = false;
    var doc = document.documentElement;
    var max = doc.scrollHeight - doc.clientHeight;
    if (bar) bar.style.transform = "scaleX(" + (max > 0 ? Math.min(1, doc.scrollTop / max) : 0) + ")";

    if (!headings.length) return;
    // the section being read is the last one whose heading has passed the
    // upper third of the screen
    var line = window.innerHeight * 0.34;
    var current = -1;
    for (var i = 0; i < headings.length; i++) {
      if (headings[i].getBoundingClientRect().top <= line) current = i;
      else break;
    }
    for (var n = 0; n < links.length; n++) {
      links[n].classList.toggle("is-current", n === current);
      links[n].classList.toggle("is-read", n < current);
      if (n === current) links[n].setAttribute("aria-current", "true");
      else links[n].removeAttribute("aria-current");
    }
    if (meter && body) {
      var r = body.getBoundingClientRect();
      var span = r.height - window.innerHeight * 0.5;
      var p = span > 0 ? Math.min(1, Math.max(0, (window.innerHeight * 0.5 - r.top) / (span + window.innerHeight * 0.5))) : 0;
      meter.style.transform = "scaleY(" + p + ")";
    }
  }

  function onScroll() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(paint);
  }

  function buildRail() {
    body = document.querySelector(".article-body");
    if (!body) return;
    var found = Array.prototype.slice.call(body.querySelectorAll("h2"));
    if (found.length < 3) return;

    // a reading page without the rail's column gets one
    var layout = body.closest(".article-layout");
    if (!layout) {
      layout = document.createElement("div");
      layout.className = "article-layout";
      body.parentNode.insertBefore(layout, body);
      layout.appendChild(body);
    }
    var rail = layout.querySelector(".article-rail");
    if (!rail) {
      rail = document.createElement("aside");
      rail.className = "article-rail";
      rail.setAttribute("aria-label", "On this page");
      layout.insertBefore(rail, body);
    }

    var used = {};
    var items = found.map(function (h, i) {
      if (!h.id) {
        var id = slug(h.textContent);
        while (used[id] || document.getElementById(id)) id += "-2";
        h.id = id;
      }
      used[h.id] = true;
      // a numbered heading carries its number in its own element
      var label = h.querySelector(".h-num") ? h.lastElementChild.textContent : h.textContent;
      label = label.replace(/^\s*\d{1,2}\.\s+/, "");
      var safe = label.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return '<li><a href="#' + h.id + '"><i>' + (i < 9 ? "0" : "") + (i + 1) + "</i><span>" + safe + "</span></a></li>";
    });

    rail.innerHTML =
      '<nav class="rail-inner">' +
        '<span class="mono rail-label">' + (rail.getAttribute("aria-label") || "On this page") + "</span>" +
        '<div class="rail-track"><i class="rail-meter"></i></div>' +
        '<ol class="rail-list">' + items.join("") + "</ol>" +
      "</nav>";
    layout.classList.add("has-rail");

    headings = found;
    links = Array.prototype.slice.call(rail.querySelectorAll("a"));
    meter = rail.querySelector(".rail-meter");
  }

  function driftFigure() {
    if (reduceMotion || typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") return;
    var img = document.querySelector(".article-figure img");
    if (!img || img.id === "artImage" || img.getAttribute("data-drift")) return; // article.js moves its own
    img.setAttribute("data-drift", "1");
    gsap.fromTo(img, { scale: 1.14, yPercent: -4 }, {
      scale: 1.02, yPercent: 4, ease: "none",
      scrollTrigger: { trigger: img.closest(".article-figure"), start: "top bottom", end: "bottom top", scrub: true },
    });
  }

  function init() {
    buildRail();
    driftFigure();
    paint();
    if (window.slQueueRefresh) window.slQueueRefresh(200);
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  window.slReader = init;
  init();
})();
