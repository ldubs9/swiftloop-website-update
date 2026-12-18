/* SwiftLoop — homepage sequences: the hero hand-over, the services index,
   the pinned loop, the work rail and the statement.

   Loaded after js/main.js. Everything here is an enhancement over markup that
   already reads correctly on its own: without GSAP, or with reduced motion,
   the page is the same content laid out statically. */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var hasGSAP = typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined";
  var motion = hasGSAP && !reduceMotion;
  var queueRefresh = window.slQueueRefresh || function () {};

  if (hasGSAP) gsap.registerPlugin(ScrollTrigger);

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  /* ---------- services: one row open at a time ----------
     Rows open on click, never on hover: opening on hover moves the rows under
     the pointer, which then opens the next one, and the list runs away. Hover
     only previews the number in the counter. */
  var list = document.getElementById("servicesList");
  if (list) {
    var rows = Array.prototype.slice.call(list.querySelectorAll(".service-row"));
    var countEl = document.querySelector("#serviceCount span");
    var openIdx = 0;
    var shown = 0;

    var setCount = function (i) {
      if (!countEl || i === shown) return;
      var dir = i > shown ? 1 : -1;
      shown = i;
      if (!motion) { countEl.textContent = pad(i + 1); return; }
      gsap.killTweensOf(countEl);
      gsap.to(countEl, {
        yPercent: -100 * dir, duration: 0.2, ease: "power2.in",
        onComplete: function () {
          countEl.textContent = pad(i + 1);
          gsap.fromTo(countEl, { yPercent: 100 * dir }, { yPercent: 0, duration: 0.5, ease: "power3.out" });
        },
      });
    };

    var openRow = function (i) {
      rows.forEach(function (row, n) {
        var on = n === i;
        row.classList.toggle("is-open", on);
        row.querySelector(".service-head").setAttribute("aria-expanded", String(on));
      });
      if (i !== openIdx) queueRefresh(700);
      openIdx = i;
      setCount(i);
    };

    // collapsed in one step, animated only from the next frame on: the page
    // must already be its settled height when the scroll triggers are measured
    list.classList.add("is-enhanced");
    requestAnimationFrame(function () { list.classList.add("is-live"); });
    rows.forEach(function (row, i) {
      row.querySelector(".service-head").addEventListener("click", function () { openRow(i); });
      row.addEventListener("pointerenter", function (e) {
        if (e.pointerType === "mouse") setCount(i);
      });
    });
    list.addEventListener("pointerleave", function () { setCount(openIdx); });
  }

  /* ---------- work rail: progress in its native (swipe) mode ---------- */
  var work = document.getElementById("work");
  var viewport = document.getElementById("workViewport");
  var track = document.getElementById("workTrack");
  var bar = document.getElementById("workBar");

  function paintBar(p) {
    if (bar) bar.style.transform = "scaleX(" + Math.max(0.04, Math.min(1, p)) + ")";
  }

  if (viewport) {
    viewport.addEventListener("scroll", function () {
      var max = viewport.scrollWidth - viewport.clientWidth;
      paintBar(max > 0 ? viewport.scrollLeft / max : 0);
    }, { passive: true });
  }

  if (!motion) return;

  var mm = gsap.matchMedia();

  /* ---------- hero hand-over ----------
     The hero is a tall track with a sticky stage. Across that travel the
     headline lifts away and the signature settles into the ring the knot has
     become (js/scene.js reads the same travel off the same element). */
  var hero = document.getElementById("hero");
  if (hero) {
    mm.add("(min-width: 768px) and (min-height: 561px)", function () {
      var inner = hero.querySelector(".hero-inner");
      var fade = hero.querySelector(".hero-fade");
      var signature = document.getElementById("heroSignature");
      var tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: hero, start: "top top", end: "bottom bottom", scrub: 0.5 },
      });
      tl.to(inner, { yPercent: -14, autoAlpha: 0, duration: 0.42, ease: "power1.in" }, 0)
        .to(fade, { opacity: 0, duration: 0.5 }, 0.05)
        .fromTo(signature,
          { autoAlpha: 0, y: 28 },
          { autoAlpha: 1, y: 0, duration: 0.32, ease: "power2.out" },
          0.56
        );
    });
  }

  /* ---------- marquee: runs harder while the page is moving ---------- */
  var marqueeAnims = [];
  document.querySelectorAll(".marquee-track").forEach(function (el) {
    if (el.getAnimations) marqueeAnims = marqueeAnims.concat(el.getAnimations());
  });
  if (marqueeAnims.length) {
    var rate = { v: 1 };
    var applyRate = function () {
      for (var i = 0; i < marqueeAnims.length; i++) marqueeAnims[i].playbackRate = rate.v;
    };
    ScrollTrigger.create({
      trigger: ".marquee",
      start: "top bottom",
      end: "bottom top",
      onUpdate: function (self) {
        var boost = Math.min(Math.abs(self.getVelocity()) / 260, 7);
        if (1 + boost < rate.v) return; // already easing down from a harder push
        rate.v = 1 + boost;
        applyRate();
        gsap.to(rate, { v: 1, duration: 1.4, ease: "power2.out", overwrite: true, onUpdate: applyRate });
      },
    });
  }

  /* ---------- scroll travel, read live ----------
     The loop and the work rail hold the screen with CSS `position: sticky`
     inside a tall section, and their progress is read off the section's own
     box on every frame. Nothing is measured ahead of time, so nothing can go
     stale: when a services row opens above and the page changes height, the
     section is simply somewhere else on the next frame. (A script-driven pin
     fixes the element at scroll positions it cached earlier, and lands on top
     of the section above the moment those are out of date.) */
  function follow(measure, paint, ease) {
    var shown = -1;
    var tick = function (time, dt) {
      var target = Math.min(1, Math.max(0, measure()));
      if (shown < 0) shown = target;
      else if (shown !== target) {
        var next = shown + (target - shown) * (1 - Math.exp(-(dt || 16.7) / ease));
        shown = Math.abs(target - next) < 0.0004 ? target : next;
      } else if (tick.painted) return;
      tick.painted = true;
      paint(shown);
    };
    gsap.ticker.add(tick);
    return function () { gsap.ticker.remove(tick); };
  }

  // 0 when the section's top meets the top of the screen, 1 when its bottom
  // meets the bottom: the stretch its sticky child holds the screen for
  function stuckProgress(section) {
    return function () {
      var r = section.getBoundingClientRect();
      var span = r.height - window.innerHeight;
      return span > 0 ? -r.top / span : 0;
    };
  }

  /* ---------- the loop ----------
     Wide screens: the section holds the screen and the ring draws itself
     through the four phases, a quarter each, then closes on its own start.
     Narrow or short screens: the same ring, as a small gauge, fills while the
     phases are read down the page. */
  var process = document.getElementById("process");
  if (process) {
    var fill = document.getElementById("loopFill");
    var phaseEl = document.getElementById("loopPhase");
    var stepsEl = document.getElementById("processSteps");
    var steps = Array.prototype.slice.call(stepsEl.querySelectorAll(".process-step"));
    var ticks = Array.prototype.slice.call(process.querySelectorAll(".loop-tick"));
    var loopline = document.getElementById("processLoopline");
    var active = -1;

    var setPhase = function (i, closed) {
      loopline.classList.toggle("is-on", !!closed);
      if (i === active) return;
      active = i;
      steps.forEach(function (s, n) { s.classList.toggle("is-active", n === i); });
      ticks.forEach(function (t, n) { t.classList.toggle("is-on", n <= i); });
      phaseEl.textContent = pad(i + 1);
      gsap.fromTo(phaseEl, { yPercent: 16, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.45, ease: "power3.out", overwrite: true });
    };

    // the ring is drawn over the first 90% of the travel; the rest is the beat
    // where the loop is closed and "repeat" lights
    var DRAW = 0.9;
    var paintLoop = function (p) {
      fill.style.strokeDashoffset = String(101 * (1 - Math.min(1, p / DRAW)));
      setPhase(Math.min(3, Math.floor(Math.min(p / DRAW, 0.9999) * 4)), p > DRAW + 0.03);
    };

    mm.add({
      pinned: "(min-width: 961px) and (min-height: 600px)",
      flow: "(max-width: 960px), (max-height: 599px)",
    }, function (ctx) {
      var pinned = ctx.conditions.pinned;
      process.classList.add("is-enhanced");
      process.classList.toggle("is-pinned", pinned);
      requestAnimationFrame(function () { process.classList.add("is-live"); });
      active = -1;
      setPhase(0, false);

      var stop = follow(pinned ? stuckProgress(process) : function () {
        // from the list's top at 72% of the screen to its bottom at 58%
        var r = stepsEl.getBoundingClientRect();
        var vh = window.innerHeight;
        return (vh * 0.72 - r.top) / (r.height + vh * 0.14);
      }, paintLoop, pinned ? 140 : 110);
      queueRefresh(0);

      return function () {
        stop();
        process.classList.remove("is-enhanced", "is-live", "is-pinned");
        loopline.classList.remove("is-on");
        fill.style.strokeDashoffset = "";
        steps.forEach(function (s, n) { s.classList.toggle("is-active", n === 0); });
        ticks.forEach(function (t) { t.classList.remove("is-on"); });
        phaseEl.textContent = "01";
        queueRefresh(0);
      };
    });
  }

  /* ---------- work rail ----------
     With a mouse and room to work in, the section holds the screen and the
     scroll drives the rail sideways, each image drifting against its frame.
     Everywhere else it stays a native swipe rail. */
  if (work && track && viewport) {
    gsap.from(track.querySelectorAll(".work-card"), {
      opacity: 0, yPercent: 9, duration: 0.95, ease: "power3.out", stagger: 0.09,
      scrollTrigger: { trigger: work, start: "top 68%", once: true },
    });

    mm.add("(min-width: 961px) and (min-height: 600px) and (hover: hover) and (pointer: fine)", function () {
      work.classList.add("is-pinned");
      viewport.scrollLeft = 0;

      var cards = Array.prototype.slice.call(track.querySelectorAll(".work-card"));
      var dist = 0;
      var frames = [];

      // the rail's travel is also the extra height the section needs
      var size = function () {
        var vw = document.documentElement.clientWidth;
        dist = Math.max(0, track.scrollWidth - vw);
        work.style.setProperty("--rail", dist + "px");
        frames = cards.map(function (card) {
          return { img: card.querySelector(".work-media img"), left: card.offsetLeft, width: card.offsetWidth, vw: vw };
        });
        queueRefresh(120);
      };
      size();
      var ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(size) : null;
      if (ro) { ro.observe(track); ro.observe(document.documentElement); }
      else window.addEventListener("resize", size);

      var stop = follow(stuckProgress(work), function (p) {
        var x = -dist * p;
        track.style.transform = "translate3d(" + x.toFixed(2) + "px,0,0)";
        paintBar(p);
        for (var i = 0; i < frames.length; i++) {
          var f = frames[i];
          if (!f.img) continue;
          // 0 as the card's left edge enters on the right, 1 as its right edge leaves on the left
          var t = Math.min(1, Math.max(0, (f.vw - (f.left + x)) / (f.vw + f.width)));
          f.img.style.transform = "translate3d(" + (-5.5 + 11 * t).toFixed(2) + "%,0,0)";
        }
      }, 150);

      return function () {
        stop();
        if (ro) ro.disconnect(); else window.removeEventListener("resize", size);
        work.classList.remove("is-pinned");
        work.style.removeProperty("--rail");
        track.style.transform = "";
        frames.forEach(function (f) { if (f.img) f.img.style.transform = ""; });
        paintBar(0);
        queueRefresh(0);
      };
    });
  }

  /* ---------- statement: inks in word by word ---------- */
  var statement = document.getElementById("statement");
  if (statement) {
    var words = statement.textContent.trim().split(/\s+/);
    statement.textContent = "";
    words.forEach(function (word, i) {
      var span = document.createElement("span");
      span.className = "w";
      span.textContent = word;
      statement.appendChild(span);
      if (i < words.length - 1) statement.appendChild(document.createTextNode(" "));
    });
    gsap.fromTo(statement.querySelectorAll(".w"),
      { opacity: 0.2 },
      {
        opacity: 1, ease: "none", stagger: 0.1,
        scrollTrigger: { trigger: statement, start: "top 82%", end: "bottom 52%", scrub: 0.4 },
      }
    );
  }

  // triggers were created out of page order across two files; sort them by
  // position so each pin's spacing is known to everything below it
  ScrollTrigger.sort();
  ScrollTrigger.refresh();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
  }
})();
