// SwiftLoop hero — particle torus-knot "loop": theme-aware, draggable and
// mouse-reactive. The particles are placed on the curve in the vertex shader,
// which is what lets the loop do four things a baked point cloud cannot:
//   · assemble itself out of scatter on arrival (uForm)
//   · run — every particle travels the curve at its own pace (uFlow)
//   · carry signal: two bright heads lap the loop with a tail behind (uPulse)
//   · untie — the first scroll relaxes the knot into the flat ring of the
//     mark (uMorph), while the camera backs off and turns to face it
import * as THREE from "three";

const canvas = document.getElementById("scene");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Two completely different lighting problems share one geometry. On ink the
// knot is light emitting into darkness, so the particles add up. On cream
// there is nothing to add to — additive blending would bleach the knot off the
// page — so on cream the particles are dark, opaque, hard-edged discs that sit
// ON the paper rather than glowing out of it.
const THEMES = {
  dark: {
    fog: 0x0a0a0c,
    blending: THREE.AdditiveBlending,
    alpha: 0.85,
    depthFade: 0.25, // additive already reads as depth on ink
    sizeScale: 0.8,  // additive glow adds its own weight
    soft: 0.05,      // wide falloff: every particle is a little light source
    twinkle: 0.35,
    hot: 0xff8a5c, // the rim of the hole runs hot; on ink it has to glow
    ring: { color: 0xff4d1f, opacity: 0.22 },
    // accent · mid · base, picked per particle by a stored roll
    palette: [0xff4d1f, 0x6b4a3a, 0xece8df],
    mix: [0.18, 0.45], // < first = accent, < second = mid, else base
  },
  light: {
    fog: 0xece8df,
    blending: THREE.NormalBlending,
    alpha: 0.98,
    depthFade: 0.42, // enough to read as depth, not enough to wash the far side out
    sizeScale: 0.72,
    soft: 0.4,       // near-solid dot with a one-pixel edge — a mark, not a mist
    twinkle: 0.16,   // ink cannot afford to flicker down to a third of itself
    hot: 0xff4d1f, // on cream the accent at full strength is the bright end
    ring: { color: 0xc4380f, opacity: 0.5 },
    palette: [0xff4d1f, 0xb8360f, 0x14131a],
    mix: [0.34, 0.56], // a third of the loop is signal orange on cream
  },
};

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function initScene() {
  const isMobile = window.innerWidth < 768;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: true,
    powerPreference: "high-performance",
  });
  // The hero is sized in svh, which is shorter than window.innerHeight on
  // mobile — measuring the canvas itself keeps the knot from stretching.
  const size = () => {
    const r = canvas.getBoundingClientRect();
    return { w: Math.max(1, r.width), h: Math.max(1, r.height) };
  };

  let { w, h } = size();
  // gl_PointSize is in DEVICE pixels, so without this the knot renders at half
  // thickness on a 2x screen — invisible once the particles are dark on cream
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h, false);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(THEMES[currentTheme()].fog, 0.012);

  const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);

  // The canvas now genuinely fills the hero, so the framing is solved from the
  // viewport rather than guessed at breakpoints. `h` and `w` are the share of
  // the hero's height and width the knot's diameter may take; whichever binds
  // first sets the camera distance. `centre` is where it sits, measured down
  // from the top of the hero.
  const KNOT_R = 5.2; // world half-extent: the ring, plus the particle scatter
  const FRAMING = {
    // wide: the loop is the headline's backdrop at full bleed — half again
    // taller than the hero, so it is cropped top and bottom and the headline
    // sits inside the arc rather than beside it.
    wide: { h: 1.56, w: 1.56, centre: 0.4 },
    // narrow: same idea, but the loop has to be twice the width of the screen
    // to cover a column of type, so it deliberately bleeds past both edges.
    // It rides high because the headline is anchored near the top here.
    mobile: { h: 1.6, w: 1.6, centre: 0.33 },
  };
  const MOBILE_AT = 768;
  // On-screen particle diameter in CSS pixels. Because gl_PointSize falls off
  // with distance, tying it to baseZ keeps the dots the same size no matter how
  // the framing moves — the knot can grow without the dots turning to gravel.
  const DOT = 3.6;

  // Cursor repulsion. The radius is derived from a CSS-pixel diameter so the
  // hover circle stays small and consistent across viewport sizes. PUSH is the
  // FRACTION of the gap to the rim that each particle closes: at 1.0 everything
  // inside the radius lands exactly on the rim. TRACK is how tightly the hole
  // follows the pointer, deliberately faster than the parallax drift.
  const REPEL_DIAMETER = 25; // 150% larger than the original 10px diameter
  const REPEL_PUSH = 0.85;
  const REPEL_TRACK = 0.2;
  const REPEL_FADE = 0.07; // ramp in/out when the pointer enters or leaves

  // The ring the knot relaxes into: its radius, the scatter around it, and the
  // share of the hero it may take once the camera has backed off to show it
  // whole. RING_TILT leaves it a touch short of face-on, so it keeps its depth.
  const RING_R = 3.2;
  const RING_BAND = 0.75;
  const RING_FIT = { h: 0.66, w: 0.76 };
  // where the ring's centre sits, down from the top of the hero. Perspective
  // drops the near edge of a tilted ring, so this is aimed above where it reads.
  const RING_CENTRE = 0.42;
  const RING_TILT = 1.3;
  const KNOT_TILT = 0.55;
  const FORM_SECONDS = 2.6;

  const tanHalfFov = () => Math.tan((camera.fov * Math.PI) / 360);
  let baseZ = 12;
  let ringZ = 20;
  let visH = 11;
  let lift = 0;

  const dotSize = () =>
    DOT * pixelRatio * baseZ * (THEMES[currentTheme()].sizeScale || 1);

  const frame = () => {
    // read off the live width, not an init-time flag, so a rotation re-frames
    const f = w < MOBILE_AT ? FRAMING.mobile : FRAMING.wide;
    const tanH = tanHalfFov();
    baseZ = Math.max(KNOT_R / (f.h * tanH), KNOT_R / (f.w * tanH * camera.aspect));
    visH = 2 * baseZ * tanH;
    lift = (0.5 - f.centre) * visH;
    // distance at which the relaxed ring fits the hero whole
    const ringHalf = RING_R + RING_BAND;
    ringZ = Math.max(ringHalf / (RING_FIT.h * tanH), ringHalf / (RING_FIT.w * tanH * camera.aspect));
    mat.uniforms.uSize.value = dotSize();
    mat.uniforms.uAspect.value = camera.aspect;
    // NDC spans two units over the canvas height, so diameter / height is the
    // equivalent radius used by the shader's screen-space distance.
    mat.uniforms.uRepelR.value = REPEL_DIAMETER / Math.max(1, h);
  };

  camera.position.set(0, 0, baseZ);

  // --- particles along a (2,3) torus knot, with radial scatter ---
  // The curve itself lives in the vertex shader. Each particle only stores
  // where along it it starts (aT) and how far off it it sits (`position`,
  // used here as the scatter offset rather than as a place in the world).
  const COUNT = isMobile ? 9000 : 26000;

  const positions = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT);
  const params = new Float32Array(COUNT);
  // the colour roll is kept so a theme swap recolours the *same* particles
  // instead of reshuffling which ones are orange
  const rolls = new Float32Array(COUNT);

  for (let i = 0; i < COUNT; i++) {
    const scatter = 0.16 + Math.pow(Math.random(), 3) * 0.85;
    positions[i * 3] = (Math.random() - 0.5) * scatter;
    positions[i * 3 + 1] = (Math.random() - 0.5) * scatter;
    positions[i * 3 + 2] = (Math.random() - 0.5) * scatter;
    params[i] = i / COUNT;
    seeds[i] = Math.random();
    rolls[i] = Math.random();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute("aT", new THREE.BufferAttribute(params, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THEMES[currentTheme()].blending,
    vertexColors: true,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: 24 },
      uNear: { value: 7 },
      uFar: { value: 19 },
      uAlpha: { value: THEMES[currentTheme()].alpha },
      uSoft: { value: THEMES[currentTheme()].soft },
      uTwinkle: { value: THEMES[currentTheme()].twinkle },
      uDepthFade: { value: THEMES[currentTheme()].depthFade },
      // cursor repulsion, all in normalised device coords so the hole stays
      // round and cursor-locked no matter how deep a given particle sits
      uCursor: { value: new THREE.Vector2(0, 0) },
      uCursorAmp: { value: 0 },
      uAspect: { value: w / h },
      uRepelR: { value: REPEL_DIAMETER / Math.max(1, h) },
      uRepelPush: { value: REPEL_PUSH },
      uHot: { value: new THREE.Color(THEMES[currentTheme()].hot) },
      uFlow: { value: 0.011 },  // laps of the curve per second, before the per-particle spread
      uPulse: { value: 0.045 }, // laps per second for the signal heads
      uMorph: { value: 0 },     // 0 = knot, 1 = the flat ring of the mark
      uForm: { value: 0 },      // 0 = scatter, 1 = assembled
    },
    vertexShader: `
      attribute float aSeed;
      attribute float aT;
      uniform float uTime;
      uniform float uFlow;
      uniform float uPulse;
      uniform float uMorph;
      uniform float uForm;
      uniform float uSize;
      uniform float uDepthFade;
      uniform float uTwinkle;
      uniform float uNear;
      uniform float uFar;
      uniform vec2 uCursor;
      uniform float uCursorAmp;
      uniform float uAspect;
      uniform float uRepelR;
      uniform float uRepelPush;
      varying vec3 vColor;
      varying float vFade;
      varying float vHot;

      const float TAU = 6.28318530718;

      // (2,3) torus knot. As m goes to 1 the minor radius collapses, and what
      // is left is the major circle, travelled twice: the ring of the mark.
      vec3 knot(float t, float m) {
        float phi = t * TAU * 2.0;
        float a = 1.15 * (1.0 - m);
        float r = 3.2 + a * cos(1.5 * phi);
        return vec3(r * cos(phi), a * sin(1.5 * phi), r * sin(phi));
      }

      float hash(float n) { return fract(sin(n) * 43758.5453123); }

      void main() {
        vColor = color;

        // every particle runs the curve at its own pace, so the loop streams
        // rather than turning as one rigid piece
        float t = fract(aT + uTime * uFlow * (0.55 + aSeed * 0.9));

        // the scatter widens into a band and flattens as the knot becomes a ring
        vec3 off = position * vec3(1.0 + uMorph * 1.1, 1.0 - uMorph * 0.6, 1.0 + uMorph * 1.1);
        vec3 p = knot(t, uMorph) + off;

        // gentle breathing drift per-particle
        p.x += sin(uTime * 0.6 + aSeed * 31.4) * 0.06;
        p.y += cos(uTime * 0.5 + aSeed * 21.7) * 0.06;
        p.z += sin(uTime * 0.4 + aSeed * 11.3) * 0.06;

        // Assembly. Each particle starts somewhere out in a shell around the
        // scene and is called in along the curve in order, so the loop is
        // written rather than faded up.
        float f = clamp(uForm * 1.7 - aT * 0.7, 0.0, 1.0);
        f = 1.0 - pow(1.0 - f, 3.0);
        vec3 from = normalize(vec3(hash(aSeed * 91.7) - 0.5, hash(aSeed * 37.3) - 0.5, hash(aSeed * 13.9) - 0.5) + 1e-4)
          * (6.0 + 7.0 * hash(aSeed * 5.1));
        p = mix(from, p, f);

        // Signal. Two heads lap the loop; d is how far behind the nearest head
        // this particle sits, so the glow is a head with a tail, not a blob.
        float d = fract((uTime * uPulse - t) * 2.0);
        float glow = exp(-d * 16.0) * f;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float twinkle = (1.0 - uTwinkle) + uTwinkle * sin(uTime * (1.0 + aSeed * 2.0) + aSeed * 50.0);
        float depthFade = 1.0 - smoothstep(uNear, uFar, -mv.z) * uDepthFade;
        vFade = twinkle * depthFade * f;

        // Repulsion is done AFTER projection: the offset is added in clip space
        // as a screen-space nudge (xy += ndcOffset * w). Doing it in world space
        // would make the near side of the knot part far more than the far side
        // and the hole would smear into an ellipse.
        vec4 clip = projectionMatrix * mv;
        float cw = max(clip.w, 1e-4);
        vec2 ndc = clip.xy / cw;
        // x is scaled by the aspect so the field is a circle on screen, not an ellipse
        vec2 delta = (ndc - uCursor) * vec2(uAspect, 1.0);
        float dist = length(delta);
        // Each particle closes a fixed fraction of its own gap to the rim, so
        // the disc inside R is mapped onto an annulus and genuinely opens. A
        // plain falloff would move the whole inner disc by a similar amount,
        // which slides the particles sideways instead of parting them. The gap
        // goes to zero at R, so the field ends without a seam.
        float gap = max(uRepelR - dist, 0.0);
        vec2 dir = dist > 1e-4 ? delta / dist : vec2(0.0, 1.0);
        clip.xy += (dir / vec2(uAspect, 1.0)) * gap * uRepelPush * uCursorAmp * cw;

        // 1 for the particles thrown furthest, 0 at the rim — after the push
        // those are the ones lining the inside of the hole
        float amt = (gap / uRepelR) * uCursorAmp;
        vHot = max(amt, glow);
        gl_PointSize = uSize * twinkle * (1.0 + amt * 0.7 + glow * 0.85) * mix(0.35, 1.0, f) * (1.0 / -mv.z);
        gl_Position = clip;
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      uniform float uSoft;
      uniform vec3 uHot;
      varying vec3 vColor;
      varying float vFade;
      varying float vHot;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        // displaced particles also charge up — the rim of the hole reads as
        // energy rather than as a bald patch
        vec3 col = mix(vColor, uHot, clamp(vHot * 0.8, 0.0, 1.0));
        float a = smoothstep(0.5, uSoft, d) * uAlpha * vFade * (1.0 + vHot * 0.55);
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.rotation.x = KNOT_TILT;
  // `position` holds offsets, so the geometry's bounds say nothing about where
  // the particles really are
  points.frustumCulled = false;
  scene.add(points);

  // faint wire ring behind, echoes the logo mark
  const ringMat = new THREE.MeshBasicMaterial({ transparent: true });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.011, 8, 220), ringMat);
  ring.rotation.x = Math.PI / 2.3;
  scene.add(ring);

  // --- theme ---
  const c = new THREE.Color();
  function applyTheme(name) {
    const th = THEMES[name] || THEMES.light;
    for (let i = 0; i < COUNT; i++) {
      const roll = rolls[i];
      c.setHex(roll < th.mix[0] ? th.palette[0] : roll < th.mix[1] ? th.palette[1] : th.palette[2]);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.attributes.color.needsUpdate = true;
    mat.blending = th.blending;
    mat.uniforms.uAlpha.value = th.alpha;
    mat.uniforms.uDepthFade.value = th.depthFade;
    mat.uniforms.uSize.value = dotSize();
    mat.uniforms.uSoft.value = th.soft;
    mat.uniforms.uTwinkle.value = th.twinkle;
    mat.needsUpdate = true;
    mat.uniforms.uHot.value.setHex(th.hot);
    ringMat.color.setHex(th.ring.color);
    ringMat.opacity = th.ring.opacity;
    scene.fog.color.setHex(th.fog);
  }

  applyTheme(currentTheme());
  frame();
  window.addEventListener("sl:themechange", (e) => {
    applyTheme(e.detail && e.detail.theme ? e.detail.theme : currentTheme());
  });

  // --- pointer parallax + cursor repulsion (mouse only — a finger has no hover) ---
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  // cursor is canvas-relative NDC; amp ramps the whole effect in and out
  const cursor = { x: 0, y: 0, tx: 0, ty: 0, amp: 0, inside: false };

  // getBoundingClientRect in a pointermove handler is a forced layout on every
  // mouse event, so the rect is cached and only re-read once the page has
  // actually moved underneath it
  let rect = canvas.getBoundingClientRect();
  let rectDirty = false;
  const canvasRect = () => {
    if (rectDirty) { rect = canvas.getBoundingClientRect(); rectDirty = false; }
    return rect;
  };

  window.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2;
    mouse.ty = (e.clientY / window.innerHeight - 0.5) * 2;

    // Tracked against the canvas, not the window, and listened for on the
    // window rather than the canvas: the headline sits on top of the hero, and
    // a pointerleave from the canvas would kill the effect every time the
    // cursor crossed the type it is supposed to be parting behind.
    const r = canvasRect();
    cursor.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    cursor.ty = -(((e.clientY - r.top) / r.height) * 2 - 1);
    cursor.inside =
      e.clientX >= r.left && e.clientX <= r.right &&
      e.clientY >= r.top && e.clientY <= r.bottom;
  }, { passive: true });

  // leaving the document entirely closes the hole
  document.addEventListener("pointerleave", () => { cursor.inside = false; });

  // --- drag to spin, on every input ---
  // Touch is the awkward case: the canvas fills the hero, so claiming every
  // gesture would trap the page. #scene carries touch-action: pan-y, which
  // hands vertical swipes back to the scroller; a horizontal swipe is not
  // claimed by the browser, so the first few pixels decide the axis and the
  // gesture is either a spin or a scroll for its whole life.
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const drag = { id: null, spinning: false, x: 0, y: 0, sx: 0, sy: 0, offX: 0, offY: 0, vx: 0, vy: 0 };
  const SENS = 0.005;
  const RELEASE = 0.55; // the throw carries, it does not launch
  const FRICTION = 0.9;

  function begin(e) {
    drag.id = e.pointerId;
    drag.spinning = false;
    drag.x = drag.sx = e.clientX;
    drag.y = drag.sy = e.clientY;
    drag.vx = drag.vy = 0;
    if (e.pointerType === "mouse") claim(e);
  }

  function claim(e) {
    drag.spinning = true;
    canvas.classList.add("is-dragging");
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  }

  function move(e) {
    if (e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;

    if (!drag.spinning) {
      const tx = Math.abs(e.clientX - drag.sx);
      const ty = Math.abs(e.clientY - drag.sy);
      if (tx < 6 && ty < 6) return;
      // a mostly-vertical first move belongs to the page, not the knot
      if (ty > tx) { drag.id = null; return; }
      claim(e);
    }

    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.vx = dx * SENS;
    drag.vy = dy * SENS;
    drag.offY += drag.vx;
    drag.offX = clamp(drag.offX + drag.vy, -1.1, 1.1);
    if (e.cancelable) e.preventDefault();
  }

  function end(e) {
    if (e.pointerId !== drag.id) return;
    drag.id = null;
    drag.spinning = false;
    drag.vx *= RELEASE;
    drag.vy *= RELEASE;
    canvas.classList.remove("is-dragging");
  }

  canvas.addEventListener("pointerdown", begin);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("lostpointercapture", end);

  let scrollY = window.scrollY;
  window.addEventListener("scroll", () => { scrollY = window.scrollY; rectDirty = true; }, { passive: true });

  // The hero is a tall track with a sticky stage (see .hero / .hero-stage).
  // `travel` is how far the page scrolls while the stage is held — the knot
  // unties across exactly that. Where the stage is not held (narrow screens,
  // no GSAP) it unties as the hero leaves instead.
  const heroEl = document.getElementById("hero") || canvas.parentElement;
  let travel = 0;
  const measureTravel = () => { travel = Math.max(0, heroEl.offsetHeight - h); };
  measureTravel();

  // Assembly waits for the curtain. js/main.js announces the moment; the flag
  // covers this module arriving after the announcement, and the timer covers
  // the announcement never coming.
  let formStart = null;
  const startForm = () => { if (formStart === null) formStart = clock.getElapsedTime(); };

  const resize = () => {
    const next = size();
    if (next.w === w && next.h === h) return; // mobile URL-bar scroll churn
    w = next.w;
    h = next.h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    frame();
    renderer.setSize(w, h, false);
    rectDirty = true;
    measureTravel();
  };

  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(resize).observe(canvas);
  } else {
    window.addEventListener("resize", resize);
  }

  const clock = new THREE.Clock();
  if (window.__slIntro) startForm();
  else {
    window.addEventListener("sl:intro", startForm, { once: true });
    setTimeout(startForm, 2600);
  }
  // a page restored part-way down has nothing to watch assemble
  if (scrollY > h * 0.5) { formStart = -1e3; }

  let morph = 0;
  let visible = true;
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0 })
    .observe(canvas);

  renderer.setAnimationLoop(() => {
    if (!visible) return;
    const t = clock.getElapsedTime();
    mat.uniforms.uTime.value = t;

    mouse.x += (mouse.tx - mouse.x) * 0.04;
    mouse.y += (mouse.ty - mouse.y) * 0.04;

    cursor.x += (cursor.tx - cursor.x) * REPEL_TRACK;
    cursor.y += (cursor.ty - cursor.y) * REPEL_TRACK;
    cursor.amp += ((cursor.inside ? 1 : 0) - cursor.amp) * REPEL_FADE;
    mat.uniforms.uCursor.value.set(cursor.x, cursor.y);
    mat.uniforms.uCursorAmp.value = cursor.amp;

    // a released drag keeps its momentum and coasts back to the idle spin
    if (!drag.spinning) {
      drag.offY += drag.vx;
      drag.offX = clamp(drag.offX + drag.vy, -1.1, 1.1);
      drag.vx *= FRICTION;
      drag.vy *= FRICTION;
      drag.offX *= 0.985; // the tilt eases home; the spin is free to stay put
    }

    mat.uniforms.uForm.value = formStart === null ? 0 : clamp((t - formStart) / FORM_SECONDS, 0, 1);

    // untie: eased toward the scroll rather than locked to it, so a flick of
    // the wheel reads as the knot relaxing, not snapping
    const held = travel > 40;
    const target = held ? clamp(scrollY / travel, 0, 1) : clamp(scrollY / (h * 0.75), 0, 1);
    morph += (target - morph) * 0.085;
    const k = morph * morph * (3 - 2 * morph);
    mat.uniforms.uMorph.value = k;

    points.rotation.y = t * 0.08 + mouse.x * 0.25 * (1 - k * 0.5) + drag.offY;
    points.rotation.x = KNOT_TILT + (RING_TILT - KNOT_TILT) * k + mouse.y * 0.18 * (1 - k * 0.5) + drag.offX;
    // The wire orbit starts across the knot and swings round to lie in the
    // ring's own plane, as its outer hairline. A torus is built in XY and the
    // particles in XZ, hence the quarter turn between the two tilts.
    ring.rotation.x = Math.PI / 2.3 + (Math.PI / 2 + RING_TILT - Math.PI / 2.3) * k;
    ring.rotation.z = t * 0.05 + drag.offY * 0.4;

    // the knot rides high behind the headline; the ring settles on centre
    const ringLift = (0.5 - RING_CENTRE) * 2 * ringZ * tanHalfFov();
    const y = lift * (1 - k) + ringLift * k;
    points.position.y = y;
    ring.position.y = y;

    // Once the stage lets go, the old parallax takes over: expressed as a share
    // of the frame so it reads the same whatever distance the framing settled on.
    const drift = held ? clamp((scrollY - travel) / h, 0, 1) : clamp(scrollY / h, 0, 1);
    const z = (baseZ + (ringZ - baseZ) * k) * (1 + drift * 0.16);
    camera.position.y = -drift * visH * 0.22;
    camera.position.z = z;
    camera.lookAt(0, -drift * visH * 0.12, 0);

    // the depth fade and the dot size are both expressed around wherever the
    // camera is now — backing off must not turn the dots to dust
    mat.uniforms.uNear.value = z - KNOT_R;
    mat.uniforms.uFar.value = z + KNOT_R;
    mat.uniforms.uSize.value = dotSize() * (1 + k * 0.5);

    renderer.render(scene, camera);
  });
}

if (canvas && !reduceMotion) initScene();
