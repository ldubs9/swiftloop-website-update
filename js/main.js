/* SwiftLoop — shared interactions: preloader, nav, reveals, counters, and the
   motion chrome every page carries (progress ring, cursor pill, clock) */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var hasGSAP = typeof gsap !== "undefined";

  if (hasGSAP && typeof ScrollTrigger !== "undefined") {
    gsap.registerPlugin(ScrollTrigger);
  }
  var canScrub = hasGSAP && typeof ScrollTrigger !== "undefined" && !reduceMotion;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  if (!hasGSAP || reduceMotion) {
    document.documentElement.classList.add("gsap-off");
  }
  // hidden start states in the stylesheet hang off this, so nothing is ever
  // left invisible without the script that reveals it
  if (canScrub) {
    document.documentElement.classList.add("has-motion");
  }

  // anything that changes the height of the page (an answer opening, a row
  // expanding) moves every trigger below it — re-measure once it has settled
  var refreshTimer = 0;
  function queueRefresh(delay) {
    if (!canScrub) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(function () { ScrollTrigger.refresh(); }, delay || 650);
  }
  window.slQueueRefresh = queueRefresh;

  /* ---------- theme switch ----------
     The theme itself is already applied by the inline resolver in <head>;
     this only owns the control, the persisted choice, and the notification
     that lets the WebGL hero repaint itself for the new surface. */
  var root = document.documentElement;
  var themeToggle = document.getElementById("themeToggle");

  function currentTheme() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function syncToggle() {
    if (!themeToggle) return;
    var dark = currentTheme() === "dark";
    themeToggle.setAttribute("aria-checked", String(dark));
    themeToggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  }

  function setTheme(next) {
    root.setAttribute("data-theme", next);
    try { localStorage.setItem("sl-theme", next); } catch (e) {}
    syncToggle();
    window.dispatchEvent(new CustomEvent("sl:themechange", { detail: { theme: next } }));
  }

  syncToggle();
  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      setTheme(currentTheme() === "dark" ? "light" : "dark");
    });
  }

  // another tab flipping the switch keeps this one in step
  window.addEventListener("storage", function (e) {
    if (e.key !== "sl-theme" || !e.newValue) return;
    var next = e.newValue === "dark" ? "dark" : "light";
    if (next === currentTheme()) return;
    root.setAttribute("data-theme", next);
    syncToggle();
    window.dispatchEvent(new CustomEvent("sl:themechange", { detail: { theme: next } }));
  });

  /* ---------- nav scroll state ---------- */
  var nav = document.getElementById("nav");
  var lastY = window.scrollY;
  var navHidden = false;
  var progressQueued = false;

  /* ---------- scroll progress ring ----------
     The mark's own ring, filling with the page; a click runs it back to zero.
     Only worth carrying on pages long enough to get lost in. */
  var toTop = null;
  if (document.documentElement.scrollHeight - window.innerHeight > 1200) {
    toTop = document.createElement("button");
    toTop.type = "button";
    toTop.className = "to-top";
    toTop.setAttribute("aria-label", "Back to top");
    toTop.innerHTML =
      '<svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle class="to-top-track" cx="50" cy="50" r="38"/>' +
      '<circle class="to-top-fill" cx="50" cy="50" r="38" pathLength="100"/></svg>';
    document.body.appendChild(toTop);
    toTop.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    });
  }

  function paintProgress() {
    progressQueued = false;
    if (!toTop) return;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var y = window.scrollY;
    toTop.style.setProperty("--p", max > 0 ? Math.min(1, y / max).toFixed(4) : "0");
    toTop.classList.toggle("is-visible", y > 600);
  }

  function onScroll() {
    var y = window.scrollY;
    if (nav) {
      nav.classList.toggle("is-scrolled", y > 40);
      // direction with a little hysteresis, so a jittery trackpad cannot make
      // the bar flap
      if (Math.abs(y - lastY) > 6) {
        var hide = y > lastY && y > 320;
        if (hide !== navHidden) {
          navHidden = hide;
          nav.classList.toggle("is-hidden", hide);
          // on a phone the ring would sit on the reading column, so it keeps
          // the bar's rhythm there: away on the way down, back on the way up
          if (toTop) toTop.classList.toggle("is-tucked", hide);
        }
        lastY = y;
      }
    }
    if (!progressQueued) {
      progressQueued = true;
      requestAnimationFrame(paintProgress);
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- inner-page hero ----------
     Portfolio, systems and the journal open on the same stage: the ring of
     the mark drawn behind the title, and a rail of telemetry under it. Added
     here, once, so the three pages cannot drift apart. */
  var pageHero = document.querySelector(".folio-hero, .systems-hero");
  if (pageHero) {
    pageHero.classList.add("page-hero");
    var NS = "http://www.w3.org/2000/svg";
    var pageRing = document.createElementNS(NS, "svg");
    pageRing.setAttribute("class", "page-ring");
    pageRing.setAttribute("viewBox", "0 0 100 100");
    pageRing.setAttribute("aria-hidden", "true");
    var ringCircle = document.createElementNS(NS, "circle");
    ringCircle.setAttribute("cx", "50");
    ringCircle.setAttribute("cy", "50");
    ringCircle.setAttribute("r", "38");
    ringCircle.setAttribute("pathLength", "100");
    pageRing.appendChild(ringCircle);
    pageHero.insertBefore(pageRing, pageHero.firstChild);

    var here = document.querySelector(".nav-links a.is-active");
    var pageRail = document.createElement("div");
    pageRail.className = "page-rail mono";
    pageRail.innerHTML =
      "<span>SwiftLoop / <b>" + (here ? here.textContent.trim() : "Studio") + "</b></span>" +
      '<span class="page-rail-geo">25.16°N / 55.20°E</span>' +
      "<span>DXB <b data-clock>--:--:--</b></span>" +
      '<span class="page-rail-cue" aria-hidden="true">Scroll</span>';
    pageHero.appendChild(pageRail);

    // two frames, so the ring's start state is painted before it is released
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { pageHero.classList.add("is-in"); });
    });

    if (canScrub) {
      gsap.to(pageRing, {
        yPercent: 22, rotation: 70, ease: "none",
        scrollTrigger: { trigger: pageHero, start: "top top", end: "bottom top", scrub: 0.6 },
      });
    }
  }

  /* ---------- Dubai clock ----------
     Truthful telemetry: the studio's local time, wherever the reader is. */
  var footBase = document.querySelector(".footer-base");
  if (footBase && !footBase.querySelector("[data-clock]")) {
    var clockSpan = document.createElement("span");
    clockSpan.className = "footer-clock";
    clockSpan.innerHTML = "DXB <b data-clock>--:--:--</b>";
    footBase.insertBefore(clockSpan, footBase.lastElementChild);
  }
  var clocks = document.querySelectorAll("[data-clock]");
  if (clocks.length && typeof Intl !== "undefined") {
    var clockFmt = null;
    try {
      clockFmt = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Dubai", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
      });
    } catch (e) {}
    if (clockFmt) {
      var tick = function () {
        var t = clockFmt.format(new Date());
        for (var i = 0; i < clocks.length; i++) clocks[i].textContent = t;
      };
      tick();
      setInterval(tick, 1000);
    }
  }

  /* ---------- arrival flags ----------
     One observer marks things as arrived; the stylesheet does the rest (the
     hairlines drawing in, the footer wordmark rising, the glyphs tracing). */
  var arrivals = document.querySelectorAll(".section-head, .split, .footer, .system-preview-item, .system-card, .advisory-steps, .folio-card, [data-inview]");
  if (arrivals.length) {
    if (typeof IntersectionObserver !== "undefined") {
      var arrive = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          arrive.unobserve(entry.target);
        });
      }, { rootMargin: "0px 0px -8% 0px" });
      arrivals.forEach(function (el) { arrive.observe(el); });
    } else {
      arrivals.forEach(function (el) { el.classList.add("is-in"); });
    }
  }

  /* ---------- mobile menu ---------- */
  var burger = document.getElementById("burger");
  var menu = document.getElementById("menu");
  if (burger && menu) {
    var setMenu = function (open, returnFocus) {
      menu.classList.toggle("is-open", open);
      burger.classList.toggle("is-open", open);
      burger.setAttribute("aria-expanded", String(open));
      burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      menu.setAttribute("aria-hidden", String(!open));
      document.body.classList.toggle("is-locked", open);
      if (open) {
        var first = menu.querySelector("a");
        if (first) first.focus();
      } else if (returnFocus) {
        burger.focus();
      }
    };

    burger.addEventListener("click", function () {
      setMenu(!menu.classList.contains("is-open"), true);
    });

    menu.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () { setMenu(false, false); });
    });

    // escape closes it; tab stays inside while it owns the screen
    document.addEventListener("keydown", function (e) {
      if (!menu.classList.contains("is-open")) return;
      if (e.key === "Escape") { setMenu(false, true); return; }
      if (e.key !== "Tab") return;
      var stops = [burger].concat(Array.prototype.slice.call(menu.querySelectorAll("a")));
      var first = stops[0];
      var last = stops[stops.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  /* ---------- preloader + hero intro ---------- */
  var preloader = document.getElementById("preloader");

  // revisit within the same session (flag set inline in <head>): skip the preloader
  if (preloader && document.documentElement.classList.contains("sl-revisit")) {
    preloader.remove();
    preloader = null;
  }

  // the WebGL hero assembles itself on this cue, so the knot is not spent
  // behind the curtain; the flag covers a module that loads after the event
  function announceIntro() {
    if (window.__slIntro) return;
    window.__slIntro = true;
    window.dispatchEvent(new CustomEvent("sl:intro"));
  }

  function heroIntro() {
    announceIntro();
    if (!hasGSAP || reduceMotion) return;
    var lines = document.querySelectorAll(".hero .line-mask > span, .folio-hero .line-mask > span, .systems-hero .line-mask > span");
    if (lines.length) {
      gsap.fromTo(lines,
        { yPercent: 110 },
        { yPercent: 0, duration: 1.1, ease: "power4.out", stagger: 0.09, delay: 0.05 }
      );
    }
    var heroReveals = document.querySelectorAll(".hero .gs-reveal, .folio-hero .gs-reveal, .systems-hero .gs-reveal");
    if (heroReveals.length) {
      gsap.to(heroReveals, {
        opacity: 1, y: 0, duration: 0.65, ease: "power3.out", stagger: 0.06, delay: 0.12,
      });
    }
  }

  if (preloader) {
    var fill = document.getElementById("preloaderFill");
    var count = document.getElementById("preloaderCount");
    var done = false;

    var finish = function () {
      if (done) return;
      done = true;
      if (hasGSAP && !reduceMotion) {
        gsap.to(preloader, {
          yPercent: -100, duration: 0.7, ease: "power4.inOut",
          onComplete: function () { preloader.remove(); },
        });
        heroIntro();
      } else {
        preloader.remove();
        heroIntro();
      }
    };

    if (hasGSAP && !reduceMotion) {
      var render = function (n) {
        n = Math.round(n);
        count.textContent = (n < 10 ? "0" : "") + n;
        fill.style.transform = "scaleX(" + n / 100 + ")";
      };

      // The bar tracks real readiness: it crawls to 90 while fonts and the
      // first paint settle, then runs to 100 the moment they land. A hard
      // ceiling keeps a stalled font or a throttled tab from trapping anyone
      // behind the curtain.
      var progress = { v: 0 };
      var crawl = gsap.to(progress, {
        v: 90, duration: 2.2, ease: "power2.out",
        onUpdate: function () { render(progress.v); },
      });

      var released = false;
      var release = function () {
        if (released) return;
        released = true;
        crawl.kill();
        gsap.to(progress, {
          v: 100, duration: 0.35, ease: "power2.out",
          onUpdate: function () { render(progress.v); },
          onComplete: finish,
        });
      };

      var ready = document.fonts && document.fonts.ready
        ? document.fonts.ready
        : Promise.resolve();
      var minShown = new Promise(function (r) { setTimeout(r, 550); });

      Promise.all([ready, minShown]).then(release);

      // Last resort. A stalled font, a paused rAF or a backgrounded tab must
      // never leave anyone behind the curtain, so this drops it outright
      // instead of animating — the animation is the thing that may be stuck.
      setTimeout(function () {
        if (done) return;
        done = true;
        // no intro here: the masked rise is the thing that may be stuck, and
        // the untouched CSS state is already the finished one
        document.documentElement.classList.add("gsap-off");
        preloader.remove();
        announceIntro();
      }, 3200);
    } else {
      finish();
    }
  } else {
    // no preloader (portfolio page, or skipped on revisit) — run intro once fonts settle
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(heroIntro);
    } else {
      heroIntro();
    }
  }

  /* ---------- scroll reveals ---------- */
  if (canScrub) {
    // batched, so siblings that arrive together rise one after another rather
    // than as a block
    var revealEls = gsap.utils.toArray(".gs-reveal").filter(function (el) {
      return !el.closest(".hero") && !el.closest(".folio-hero") && !el.closest(".systems-hero"); // handled by intro
    });
    if (revealEls.length) {
      ScrollTrigger.batch(revealEls, {
        start: "top 88%",
        once: true,
        onEnter: function (batch) {
          gsap.to(batch, { opacity: 1, y: 0, duration: 0.8, ease: "power3.out", stagger: 0.07, overwrite: true });
        },
      });
    }

    // section titles: each line rises out of its own mask. The lines are cut
    // at the <br>s the markup already carries, so the copy stays the author's.
    document.querySelectorAll(".section-title").forEach(function (el) {
      if (el.querySelector(".line-mask")) return;
      el.innerHTML = el.innerHTML.split(/<br\s*\/?>/i).map(function (part) {
        return '<span class="line-mask"><span>' + part.trim() + " </span></span>";
      }).join("");
      gsap.fromTo(el.querySelectorAll(".line-mask > span"),
        { yPercent: 108 },
        {
          yPercent: 0, duration: 1.05, ease: "power4.out", stagger: 0.09,
          scrollTrigger: { trigger: el, start: "top 90%", once: true },
        }
      );
    });

    // CTA title lines
    document.querySelectorAll(".cta .line-mask > span").forEach(function (el, i) {
      gsap.fromTo(el, { yPercent: 110 }, {
        yPercent: 0, duration: 1, ease: "power4.out", delay: i * 0.08,
        scrollTrigger: { trigger: el.closest(".cta"), start: "top 75%", once: true },
      });
    });
  } else {
    // no GSAP / reduced motion: make everything visible
    document.querySelectorAll(".gs-reveal").forEach(function (el) {
      el.style.opacity = 1;
      el.style.transform = "none";
    });
  }

  /* ---------- metric counters ---------- */
  var metrics = document.querySelectorAll("[data-count]");
  if (metrics.length) {
    var animateCount = function (el) {
      var target = parseFloat(el.getAttribute("data-count"));
      var decimals = parseInt(el.getAttribute("data-decimals") || "0", 10);
      var suffix = el.getAttribute("data-suffix") || "";
      var render = function (v) {
        var txt = decimals ? v.toFixed(decimals) : Math.round(v).toLocaleString("en-US");
        el.innerHTML = txt + (suffix ? "<sup>" + suffix + "</sup>" : "");
      };
      if (hasGSAP && !reduceMotion) {
        var obj = { v: 0 };
        gsap.to(obj, {
          v: target, duration: 1.8, ease: "power2.out",
          onUpdate: function () { render(obj.v); },
          scrollTrigger: { trigger: el, start: "top 90%", once: true },
        });
      } else {
        render(target);
      }
    };
    metrics.forEach(animateCount);
  }

  /* ---------- CTA ring ----------
     The closing section's ring draws itself behind the headline as it arrives. */
  if (canScrub) {
    document.querySelectorAll(".cta").forEach(function (cta) {
      cta.insertAdjacentHTML("afterbegin",
        '<svg class="cta-ring" viewBox="0 0 100 100" aria-hidden="true">' +
        '<circle cx="50" cy="50" r="38" pathLength="100"/></svg>');
      cta.classList.add("has-ring");
      gsap.fromTo(cta.querySelector(".cta-ring circle"),
        { strokeDashoffset: 101 },
        {
          strokeDashoffset: 0, ease: "none",
          scrollTrigger: { trigger: cta, start: "top 92%", end: "top 12%", scrub: 0.6 },
        }
      );
    });

    document.addEventListener("toggle", function (e) {
      if (e.target && e.target.classList && e.target.classList.contains("faq-item")) queueRefresh();
    }, true);
  }

  /* ---------- pointer-only polish ---------- */
  if (hasGSAP && !reduceMotion && finePointer) {
    // magnetic primary actions: the button leans a little toward the cursor
    document.querySelectorAll(".hero-actions .btn, .cta-actions .btn, .error-actions .btn").forEach(function (el) {
      var xTo = gsap.quickTo(el, "x", { duration: 0.5, ease: "power3.out" });
      var yTo = gsap.quickTo(el, "y", { duration: 0.5, ease: "power3.out" });
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * 0.22);
        yTo((e.clientY - (r.top + r.height / 2)) * 0.32);
      });
      el.addEventListener("pointerleave", function () { xTo(0); yTo(0); });
    });

    // a pill that rides the cursor over anything that opens a case
    var CASE_TARGETS = ".work-card:not(.work-card--more), .folio-card";
    if (document.querySelector(CASE_TARGETS)) {
      var pill = document.createElement("div");
      pill.className = "cursor-pill";
      pill.setAttribute("aria-hidden", "true");
      pill.textContent = "View case ↗";
      document.body.appendChild(pill);
      document.documentElement.classList.add("has-cursor");
      gsap.set(pill, { xPercent: -50, yPercent: -50 });
      var pillX = gsap.quickTo(pill, "x", { duration: 0.35, ease: "power3.out" });
      var pillY = gsap.quickTo(pill, "y", { duration: 0.35, ease: "power3.out" });
      window.addEventListener("pointermove", function (e) {
        if (e.pointerType !== "mouse") return;
        pillX(e.clientX);
        pillY(e.clientY);
        var over = e.target && e.target.closest ? e.target.closest(CASE_TARGETS) : null;
        pill.classList.toggle("is-active", !!over);
      }, { passive: true });
      document.addEventListener("pointerleave", function () { pill.classList.remove("is-active"); });
      window.addEventListener("scroll", function () { pill.classList.remove("is-active"); }, { passive: true });
    }
  }

  // the wash of signal on the system cards follows the pointer
  if (finePointer) {
    document.querySelectorAll(".system-preview-item, .system-card").forEach(function (card) {
      card.addEventListener("pointermove", function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty("--mx", (e.clientX - r.left) + "px");
        card.style.setProperty("--my", (e.clientY - r.top) + "px");
      });
    });
  }
})();
