// ============================================================
// SwiftLoop — build the Journal from content/articles/*.md
//
//   node scripts/prerender.mjs
//
// One run brings every static part of the journal up to date:
//
//   journal/<slug>/index.html   a page per LIVE article
//   journal/articles.json       the list the /journal page reads
//   journal/index.html          the newest entries, written into the
//                               page between the journal:list markers
//   sitemap.xml                 live article URLs (other URLs kept)
//   feed.xml                    RSS of live articles
//   supabase/sync.sql           optional upsert of every article, for
//                               keeping the Supabase copy in step
//
// "Live" means date <= today in Dubai. A scheduled article is one
// whose date is still in the future: nothing is generated for it and
// it appears nowhere until a run on or after its date.
// .github/workflows/journal.yml runs this every day and commits the
// result, which is what releases each Friday's article.
//
// The output depends only on the markdown and on today's date, so a
// run on a day with nothing new changes no files.
//
// Override the date with PRERENDER_TODAY=YYYY-MM-DD.
// ============================================================

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const ARTICLES_DIR = join(ROOT, "content", "articles");
const OUT_DIR = join(ROOT, "journal");
const ORIGIN = "https://www.swiftloop.tech";
const TODAY =
  process.env.PRERENDER_TODAY ||
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
if (!/^\d{4}-\d{2}-\d{2}$/.test(TODAY)) throw new Error(`bad date: ${TODAY}`);

const STATIC_LIST = 12; // entries written into journal/index.html as plain HTML

// ---- frontmatter ----
function parse(raw) {
  const m = raw.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error("no frontmatter");
  const fm = {};
  for (const line of m[1].split("\n")) {
    const mm = line.match(/^(\w+):\s*(.*)$/);
    if (!mm) continue;
    let [, k, v] = mm;
    v = v.trim();
    if (v.startsWith("[") && v.endsWith("]")) {
      fm[k] = v.slice(1, -1).split(",").map((s) => s.trim().replace(/^"|"$/g, "")).filter(Boolean);
    } else fm[k] = v.replace(/^"|"$/g, "");
  }
  return { fm, body: m[2] };
}

function cleanBody(body) {
  let b = body.replace(/^\s+/, "");
  b = b.replace(/^!\[[^\]]*\]\([^)]*\)\s*/, ""); // hero image
  b = b.replace(/^#\s+.*\n?/, ""); // first H1
  return b.replace(/^\s+/, "").replace(/\s+$/, "");
}

const esc = (s) =>
  String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---- inline markdown -> html (operates on already-escaped text) ----
function inline(text) {
  let t = esc(text);
  t = t.replace(/`([^`]+)`/g, (_, c) => `<code>${c}</code>`);
  t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const ext = /^https?:\/\//.test(href);
    return `<a href="${href}"${ext ? ' target="_blank" rel="noopener"' : ""}>${label}</a>`;
  });
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  return t;
}

const slugify = (s) =>
  s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "section";

// ---- block markdown -> html ----
// Beyond the plain conversion this does three things for the page design:
// every h2 gets an id (the contents rail links to them), a heading that opens
// with "3. " becomes a numbered heading, and the "The takeaway" section is
// wrapped so it can be set apart.
function mdToHtml(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  const used = new Set();
  let inTakeaway = false;
  const closeTakeaway = () => { if (inTakeaway) { out.push("</aside>"); inTakeaway = false; } };
  let i = 0;
  while (i < lines.length) {
    let line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.trim() === "---") { closeTakeaway(); out.push("<hr />"); i++; continue; }
    if (/^##\s+/.test(line)) {
      closeTakeaway();
      const text = line.replace(/^##\s+/, "").trim();
      const num = text.match(/^(\d{1,2})\.\s+(.*)$/);
      let id = slugify(num ? num[2] : text);
      while (used.has(id)) id += "-2";
      used.add(id);
      if (/^the takeaway$/i.test(text)) {
        inTakeaway = true;
        out.push(`<aside class="article-takeaway">`);
        out.push(`<h2 id="${id}">${inline(text)}</h2>`);
      } else if (num) {
        out.push(`<h2 id="${id}" class="is-numbered"><span class="h-num">${num[1].padStart(2, "0")}</span><span>${inline(num[2])}</span></h2>`);
      } else {
        out.push(`<h2 id="${id}">${inline(text)}</h2>`);
      }
      i++; continue;
    }
    if (/^###\s+/.test(line)) { out.push(`<h3>${inline(line.replace(/^###\s+/, ""))}</h3>`); i++; continue; }
    if (/^[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) { items.push(`<li>${inline(lines[i].replace(/^[-*]\s+/, ""))}</li>`); i++; }
      out.push(`<ul>${items.join("")}</ul>`); continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) { items.push(`<li>${inline(lines[i].replace(/^\d+\.\s+/, ""))}</li>`); i++; }
      out.push(`<ol>${items.join("")}</ol>`); continue;
    }
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, "")); i++; }
      out.push(`<blockquote>${inline(buf.join(" "))}</blockquote>`); continue;
    }
    // paragraph: gather until blank
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(##|###|[-*]\s|\d+\.\s|>\s?|---$)/.test(lines[i])) { buf.push(lines[i]); i++; }
    out.push(`<p>${inline(buf.join(" "))}</p>`);
  }
  closeTakeaway();
  return out.join("\n        ");
}

// ---- shared chrome (kept in step with the hand-written pages) ----
const MOON = `<svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1Z"/></svg>`;
const SUN = `<svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.4v2.3M12 19.3v2.3M4.2 4.2l1.7 1.7M18.1 18.1l1.7 1.7M2.4 12h2.3M19.3 12h2.3M4.2 19.8l1.7-1.7M18.1 5.9l1.7-1.7"/></svg>`;

const NAV = `
  <header class="nav" id="nav">
    <a href="/" class="nav-logo" aria-label="SwiftLoop — home">Swift<em>Loop</em><em>.</em></a>
    <nav class="nav-links" aria-label="Primary">
      <a href="/#services">Services</a>
      <a href="/#process">Process</a>
      <a href="/portfolio">Portfolio</a>
      <a href="/systems">Systems</a>
      <a href="/journal" class="is-active">Journal</a>
    </nav>
    <div class="nav-tail">
      <a href="https://wa.me/971509725199?text=Hi%20SwiftLoop%2C%20I%27d%20like%20to%20discuss%20a%20website%2C%20custom%20software%20or%20AI%20advisory%20engagement." target="_blank" rel="noopener" class="btn btn--small nav-cta">Start a conversation</a>
      <button class="theme-toggle" id="themeToggle" type="button" role="switch" aria-checked="false" aria-label="Dark mode">
        ${MOON}
        ${SUN}
      </button>
      <button class="burger" id="burger" aria-label="Open menu" aria-expanded="false" aria-controls="menu"><span></span><span></span></button>
    </div>
  </header>
  <div class="menu" id="menu" aria-hidden="true">
    <nav class="menu-links" aria-label="Mobile">
      <a href="/#services"><i>01</i>Services</a>
      <a href="/#process"><i>02</i>Process</a>
      <a href="/portfolio"><i>03</i>Portfolio</a>
      <a href="/systems"><i>04</i>Systems</a>
      <a href="/journal"><i>05</i>Journal</a>
      <a href="/#contact"><i>06</i>Contact</a>
    </nav>
    <div class="menu-foot mono">
      <a href="https://wa.me/971509725199" target="_blank" rel="noopener">WA +971 50 972 5199</a>
      <a href="mailto:info@swiftloop.tech">info@swiftloop.tech</a>
    </div>
  </div>`;

const FOOTER = `
  <footer class="footer">
    <div class="footer-grid">
      <div class="footer-brand">
        <span class="nav-logo">Swift<em>Loop</em><em>.</em></span>
        <p>A Dubai studio for AI advisory, bespoke systems, automation and digital experiences. Strategy first. Built to work.</p>
        <address class="footer-addr mono">Dubai, United Arab Emirates</address>
      </div>
      <div class="footer-col">
        <h3 class="mono">Studio</h3>
        <a href="/#services">Services</a>
        <a href="/#process">Process</a>
        <a href="/#faq">FAQ</a>
        <a href="/portfolio">Portfolio</a>
        <a href="/systems">Systems</a>
        <a href="/journal">Journal</a>
        <a href="/docs">Knowledge</a>
      </div>
      <div class="footer-col">
        <h3 class="mono">Social</h3>
        <a href="https://www.linkedin.com/company/135106065/" target="_blank" rel="noopener">LinkedIn</a>
        <span class="footer-soon">X / Twitter <i>Soon</i></span>
      </div>
      <div class="footer-col">
        <h3 class="mono">Contact</h3>
        <a href="https://wa.me/971509725199" target="_blank" rel="noopener">WhatsApp +971 50 972 5199</a>
        <a href="mailto:info@swiftloop.tech">info@swiftloop.tech</a>
      </div>
    </div>
    <div class="footer-base mono">
      <span>© 2026 SwiftLoop Studio</span>
      <span>Dubai / Remote — GMT+4</span>
    </div>
  </footer>`;

const stamp = (ymd) => `${ymd}T09:00:00+04:00`;

function fmtDate(ymd) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dubai" }).format(new Date(stamp(ymd)));
}

function rfc822(ymd) {
  const d = new Date(stamp(ymd));
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", weekday: "short", day: "2-digit", month: "short", year: "numeric" })
      .formatToParts(d).map((x) => [x.type, x.value])
  );
  return `${p.weekday}, ${p.day} ${p.month} ${p.year} 09:00:00 +0400`;
}

// a card as the journal list and the "keep reading" rows draw it
function card(a, { index = "", lazy = true, withText = true } = {}) {
  return `<a class="jr-card" href="/journal/${a.slug}">
        <div class="jr-card-media">${index ? `<span class="jr-card-index">${index}</span>` : ""}${a.image ? `<img src="${esc(a.image)}" alt="${esc(a.imageAlt || a.title)}"${lazy ? ' loading="lazy"' : ""} decoding="async" />` : ""}</div>
        <div class="jr-card-body">
          <div class="jr-meta"><span class="cat">${esc(a.category)}</span><i class="dot"></i><span>${fmtDate(a.date)}</span>${a.readTime ? `<i class="dot"></i><span>${esc(a.readTime)}</span>` : ""}</div>
          <h3>${esc(a.title)}</h3>${withText ? `
          <p>${esc(a.description)}</p>` : ""}
        </div>
      </a>`;
}

function page(a, { related, older, newer, number }) {
  const url = `${ORIGIN}/journal/${a.slug}`;
  const metaRow = `<span class="cat">${esc(a.category)}</span><i class="dot"></i><span>${fmtDate(a.date)}</span>${a.readTime ? `<i class="dot"></i><span>${esc(a.readTime)}</span>` : ""}<i class="dot"></i><span class="article-author">By SwiftLoop Studio</span>`;
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.description,
    image: a.image ? [a.image] : undefined,
    datePublished: stamp(a.date),
    dateModified: stamp(a.date),
    articleSection: a.category,
    keywords: (a.keywords || []).join(", "),
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    author: { "@type": "Organization", name: "SwiftLoop" },
    publisher: { "@type": "Organization", name: "SwiftLoop", url: ORIGIN + "/" },
  }).replace(/</g, "\\u003c");
  const enc = encodeURIComponent;
  const pager = (x, cls, label) => x
    ? `<a class="pager-link ${cls}" href="/journal/${x.slug}"><span class="mono">${label}</span><strong>${esc(x.title)}</strong></a>`
    : `<span class="pager-link ${cls} is-empty" aria-hidden="true"></span>`;

  return `<!DOCTYPE html>
<html lang="en" class="no-js">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(a.title)} — SwiftLoop Journal</title>
  <meta name="description" content="${esc(a.description)}" />
  <meta name="author" content="SwiftLoop Studio" />
  <link rel="canonical" href="${url}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <meta name="geo.region" content="AE-DU" /><meta name="geo.placename" content="Dubai" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="SwiftLoop" />
  <meta property="og:title" content="${esc(a.title)}" />
  <meta property="og:description" content="${esc(a.description)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${esc(a.image)}" />
  <meta property="article:published_time" content="${stamp(a.date)}" />
  <meta property="article:section" content="${esc(a.category)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(a.title)}" />
  <meta name="twitter:image" content="${esc(a.image)}" />
  <link rel="alternate" type="application/rss+xml" title="SwiftLoop Journal" href="/feed.xml" />
  <link rel="preconnect" href="https://images.unsplash.com" crossorigin />
  <link rel="preload" href="/fonts/mirava-regular.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/fonts/oxanium-variable.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/fonts/doto-variable.woff2" as="font" type="font/woff2" crossorigin />
  <script>
    (function(){var t="light";try{if(localStorage.getItem("sl-theme")==="dark")t="dark";}catch(e){}document.documentElement.setAttribute("data-theme",t);})();
  </script>
  <link rel="stylesheet" href="/css/style.css" />
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ccircle cx='50' cy='50' r='38' fill='none' stroke='%23ff4d1f' stroke-width='14'/%3E%3C/svg%3E" />
  <script>
    (function(){try{if(sessionStorage.getItem("sl-visited"))document.documentElement.classList.add("sl-revisit");sessionStorage.setItem("sl-visited","1");}catch(e){}document.documentElement.classList.remove("no-js");})();
  </script>
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body>
  <a class="skip-link" href="#top">Skip to content</a>
  <div class="grain" aria-hidden="true"></div>
  <div class="read-progress" id="readProgress" aria-hidden="true"></div>
${NAV}
  <main id="top" tabindex="-1">
    <article class="article">
      <header class="article-hero article-wrap">
        <div class="article-hero-top">
          <a href="/journal" class="article-back">← Back to journal</a>
          <span class="mono article-no">Entry <b>${String(number).padStart(3, "0")}</b></span>
        </div>
        <div class="jr-meta">${metaRow}</div>
        <h1 class="article-title">${esc(a.title)}</h1>
        <p class="article-lede">${esc(a.description)}</p>
      </header>
      ${a.image ? `<figure class="article-figure"><div class="frame"><img src="${esc(a.image)}" alt="${esc(a.imageAlt || a.title)}" fetchpriority="high" decoding="async" /></div></figure>` : ""}
      <div class="article-layout">
        <aside class="article-rail" id="articleRail" aria-label="In this entry"></aside>
        <div class="article-body" id="articleBody">
        ${a.bodyHtml}
        </div>
        <div class="article-end">
          <span class="mono">Designed by hand, run by machine.</span>
          <div class="article-share" aria-label="Share">
            <a href="https://twitter.com/intent/tweet?text=${enc(a.title)}&url=${enc(url)}" target="_blank" rel="noopener" aria-label="Share on X">X</a>
            <a href="https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}" target="_blank" rel="noopener" aria-label="Share on LinkedIn">in</a>
            <a href="https://wa.me/?text=${enc(a.title + " " + url)}" target="_blank" rel="noopener" aria-label="Share on WhatsApp">WA</a>
          </div>
        </div>
      </div>
    </article>
    ${older || newer ? `<nav class="article-pager" aria-label="More entries">
      ${pager(older, "pager-prev", "← Previous entry")}
      ${pager(newer, "pager-next", "Next entry →")}
    </nav>` : ""}
    ${related.length ? `<section class="related">
      <div class="section-head"><h2 class="section-title">Keep reading</h2><span class="section-kicker mono">More in ${esc(a.category)}</span></div>
      <div class="related-grid">${related.map((r) => card(r, { withText: false })).join("\n      ")}</div>
    </section>` : ""}
    <section class="section cta" id="contact">
      <h2 class="cta-title"><span class="line-mask"><span>Your project</span></span><span class="line-mask"><span class="outline">next?</span></span></h2>
      <p class="gs-reveal">One call. We'll map your funnel and your busywork — and show you what the loop looks like.</p>
      <div class="cta-actions gs-reveal">
        <a class="btn" href="https://wa.me/971509725199?text=Hi%20SwiftLoop%2C%20I%27d%20like%20to%20discuss%20a%20project." target="_blank" rel="noopener">Chat on WhatsApp <span class="arrow">→</span></a>
        <a class="btn btn--ghost" href="mailto:info@swiftloop.tech">info@swiftloop.tech</a>
      </div>
    </section>
  </main>
${FOOTER}
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/ScrollTrigger.min.js"></script>
  <script src="/js/main.js" defer></script>
  <script src="/js/reader.js" defer></script>
</body>
</html>
`;
}

// ---- read ----
const files = readdirSync(ARTICLES_DIR).filter((f) => f.endsWith(".md") && f !== "index.md").sort();
const all = files.map((f) => {
  const { fm, body } = parse(readFileSync(join(ARTICLES_DIR, f), "utf8"));
  const slug = fm.slug || f.replace(/\.md$/, "");
  if (slug !== f.replace(/\.md$/, "")) throw new Error(`${f}: slug "${slug}" does not match the file name`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fm.date || "")) throw new Error(`${f}: missing or malformed date`);
  if (!fm.title) throw new Error(`${f}: missing title`);
  const md = cleanBody(body);
  return {
    slug,
    title: fm.title,
    description: fm.description || "",
    category: fm.category || "Journal",
    keywords: fm.keywords || [],
    readTime: fm.readTime || "",
    image: fm.image || "",
    imageAlt: fm.imageAlt || "",
    date: fm.date,
    md,
    bodyHtml: mdToHtml(md),
  };
});

// newest first; the slug settles two entries that share a date
const byNewest = (a, b) => (a.date === b.date ? (a.slug < b.slug ? -1 : 1) : a.date < b.date ? 1 : -1);
const live = all.filter((a) => a.date <= TODAY).sort(byNewest);
const scheduled = all.filter((a) => a.date > TODAY).sort(byNewest).reverse();

// ---- article pages ----
live.forEach((a, i) => {
  const related = live.filter((x) => x.category === a.category && x.slug !== a.slug).slice(0, 3);
  const dir = join(OUT_DIR, a.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), page(a, {
    related,
    newer: live[i - 1],
    older: live[i + 1],
    number: live.length - i,
  }), "utf8");
});

// ---- the list the journal page reads ----
const manifest = live.map((a) => ({
  slug: a.slug,
  title: a.title,
  description: a.description,
  category: a.category,
  keywords: a.keywords,
  read_time: a.readTime,
  image: a.image,
  image_alt: a.imageAlt,
  published_at: stamp(a.date),
}));
writeFileSync(join(OUT_DIR, "articles.json"), JSON.stringify(manifest) + "\n", "utf8");

// ---- newest entries as plain HTML inside journal/index.html ----
const indexPath = join(OUT_DIR, "index.html");
let wroteIndex = false;
if (existsSync(indexPath)) {
  let html = readFileSync(indexPath, "utf8");
  const re = /(<!-- journal:list -->)[\s\S]*?(<!-- \/journal:list -->)/;
  if (re.test(html)) {
    // the newest entry is the featured card; the twelve after it open the list
    const cards = live.slice(1, 1 + STATIC_LIST)
      .map((a, i) => card(a, { index: `${String(i + 1).padStart(2, "0")} / ${live.length - 1}`, lazy: i > 2 }))
      .join("\n      ");
    html = html.replace(re, (m, open, close) => `${open}\n      ${cards}\n      ${close}`);
    const top = live[0];
    const featured = `<a class="jr-featured-card" href="/journal/${top.slug}">
        <div class="jr-featured-media"><span class="jr-featured-flag">Latest</span>${top.image ? `<img src="${esc(top.image)}" alt="${esc(top.imageAlt || top.title)}" fetchpriority="high" decoding="async" />` : ""}</div>
        <div class="jr-featured-body">
          <div class="jr-meta"><span class="cat">${esc(top.category)}</span><i class="dot"></i><span>${fmtDate(top.date)}</span>${top.readTime ? `<i class="dot"></i><span>${esc(top.readTime)}</span>` : ""}</div>
          <h2>${esc(top.title)}</h2>
          <p>${esc(top.description)}</p>
          <span class="btn btn--ghost">Read the entry <span class="arrow">→</span></span>
        </div>
      </a>`;
    html = html.replace(/(<!-- journal:featured -->)[\s\S]*?(<!-- \/journal:featured -->)/, (m, open, close) => `${open}\n      ${featured}\n      ${close}`);
    html = html.replace(/(id="jrCount">)[^<]*/, (m, open) => open + live.length);
    writeFileSync(indexPath, html, "utf8");
    wroteIndex = true;
  }
}

// ---- sitemap.xml: keep every non-article URL, rewrite the article ones ----
const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const sitemapPath = join(ROOT, "sitemap.xml");
if (existsSync(sitemapPath)) {
  const old = readFileSync(sitemapPath, "utf8");
  const head = old.slice(0, old.indexOf("<url>")).replace(/\s+$/, "");
  const kept = (old.match(/<url>[\s\S]*?<\/url>/g) || [])
    .filter((u) => !/<loc>[^<]*\/journal\/[^<]+<\/loc>/.test(u))
    .map((u) => (/<loc>[^<]*\/journal<\/loc>/.test(u) && live[0]
      ? u.replace(/<lastmod>[^<]*<\/lastmod>/, `<lastmod>${live[0].date}</lastmod>`)
      : u));
  const entries = live.slice().reverse().map((a) => `<url>
    <loc>${ORIGIN}/journal/${a.slug}</loc>
    <lastmod>${a.date}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>${a.image ? `
    <image:image>
      <image:loc>${xml(a.image)}</image:loc>
      <image:title>${xml(a.title)}</image:title>
    </image:image>` : ""}
  </url>`);
  writeFileSync(sitemapPath, `${head}\n  ${kept.concat(entries).join("\n  ")}\n</urlset>\n`, "utf8");
}

// ---- feed.xml ----
const feedItems = live.map((a) => `    <item>
      <title>${xml(a.title)}</title>
      <link>${ORIGIN}/journal/${a.slug}</link>
      <guid isPermaLink="true">${ORIGIN}/journal/${a.slug}</guid>
      <pubDate>${rfc822(a.date)}</pubDate>
      <description><![CDATA[${a.description}${a.image ? ` <p><img src="${xml(a.image)}" alt="${xml(a.title)}" /></p>` : ""}]]></description>
      <category>${xml(a.category)}</category>
    </item>`).join("\n");
writeFileSync(join(ROOT, "feed.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>SwiftLoop Journal</title>
    <link>${ORIGIN}/journal</link>
    <description>Field notes on web design, AI automation, branding and custom systems for premium businesses in Dubai and the UAE.</description>
    <language>en-AE</language>
    <atom:link href="${ORIGIN}/feed.xml" rel="self" type="application/rss+xml" />
    <lastBuildDate>${live[0] ? rfc822(live[0].date) : rfc822(TODAY)}</lastBuildDate>
${feedItems}
  </channel>
</rss>
`, "utf8");

// ---- supabase/sync.sql: every article, scheduled ones included ----
// The site no longer needs the database to list or show articles; this keeps
// the copy there in step for anything else that reads it. Rows dated in the
// future stay hidden by the table's row-level policy until their date.
function dollar(str) {
  let tag = "body";
  while (str.includes("$" + tag + "$")) tag += "x";
  return `$${tag}$${str}$${tag}$`;
}
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const pgArray = (arr) => (arr && arr.length ? "'{" + arr.map((s) => '"' + String(s).replace(/"/g, '\\"').replace(/'/g, "''") + '"').join(",") + "}'" : "'{}'");
let sql = `-- ============================================================
-- SwiftLoop Journal — sync (${all.length} articles)
-- Generated by scripts/prerender.mjs from content/articles — do not edit.
-- Safe to run again at any time: it inserts new rows and updates
-- existing ones by slug. It never deletes, and it leaves the
-- published and featured flags of existing rows alone.
-- ============================================================

`;
for (const a of all.slice().sort(byNewest).reverse()) {
  sql += `insert into public.swiftloop_articles
  (slug, title, description, body, category, keywords, read_time, image, image_alt, published_at)
values
  (${q(a.slug)}, ${q(a.title)}, ${q(a.description)}, ${dollar(a.md)}, ${q(a.category)}, ${pgArray(a.keywords)}, ${q(a.readTime)}, ${q(a.image)}, ${q(a.imageAlt)}, ${q(stamp(a.date))})
on conflict (slug) do update set
  title = excluded.title,
  description = excluded.description,
  body = excluded.body,
  category = excluded.category,
  keywords = excluded.keywords,
  read_time = excluded.read_time,
  image = excluded.image,
  image_alt = excluded.image_alt,
  published_at = excluded.published_at;

`;
}
writeFileSync(join(ROOT, "supabase", "sync.sql"), sql, "utf8");

console.log(`Journal built for ${TODAY}: ${live.length} live, ${scheduled.length} scheduled.`);
if (live[0]) console.log(`Newest live: ${live[0].date}  ${live[0].slug}`);
if (scheduled[0]) console.log(`Next release: ${scheduled[0].date}  ${scheduled[0].slug}`);
if (!wroteIndex) console.log("Note: journal/index.html has no journal:list markers — the static list was not written.");
