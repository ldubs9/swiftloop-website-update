---
title: "Dark Mode, Done Properly"
slug: "dark-mode-done-properly"
description: "A dark theme is a second design, not an inverted one. How to build dark mode that keeps your brand, contrast and readability intact."
keywords: ["dark mode web design", "dark theme website", "design tokens", "website colour contrast"]
category: "Brand & Design"
date: "2027-03-26"
readTime: "4 min"
image: "https://images.unsplash.com/photo-1559028012-481c04fa702d?auto=format&fit=crop&w=1600&q=80"
imageAlt: "Design wireframes and devices"
---

![Design wireframes and devices](https://images.unsplash.com/photo-1559028012-481c04fa702d?auto=format&fit=crop&w=1600&q=80)

# Dark Mode, Done Properly

Many of your visitors browse with their phone or laptop set to dark, often in the evening. A site that ignores that setting greets them with a white glare. A site that handles it badly is worse — grey text on black, a logo that disappears, a booking widget that stays bright white. This is how we approach a dark theme so it reads as part of the brand rather than an afterthought.

## Dark is a second design, not an inverted one

Flipping the colours is the fastest route and the one that fails. Pure white text on pure black is tiring to read at length. Shadows stop separating layers, because there is nothing darker to cast them onto. Brand colours chosen for a white page turn loud on a dark one.

A proper dark theme gets the same care as the light one: the same layout and hierarchy, with a separate set of colour decisions made on purpose.

## Build from the surfaces up

On a light page, depth comes from shadow. On a dark page, it comes from lightness — the further forward a surface sits, the lighter it gets. So we start with a small set of surface tones rather than a single black.

- **Background** — a deep near-black, usually tinted slightly towards the brand's own hue.
- **Raised surfaces** — cards, menus and pop-ups, each a step lighter than the layer beneath.
- **Text** — an off-white for body copy, with dimmer tints for secondary text and captions.
- **Borders** — thin, quiet lines that do the separating work shadows did in the light theme.

## Recheck every colour, image and weight

Everything that worked in light needs a second look in dark.

- **Brand colours** — saturated colours can vibrate against a dark background. A slightly lighter, calmer version usually reads as the same colour and is easier on the eye.
- **Contrast** — every text and background pair is tested again against accessibility contrast guidelines. Passing in light says nothing about dark.
- **Type** — light text on dark renders differently, so weights and spacing are checked on real screens, in Arabic and English, rather than assumed.
- **Logos and images** — a dark logo on a transparent background vanishes. Product photos shot on white become bright rectangles. Each needs a dark version or a considered frame.
- **Embedded pieces** — maps, booking widgets, payment forms and chat bubbles often ignore your theme. Theme them where you can, and give them a deliberate container where you cannot.

## Respect the setting, then offer the choice

The site should follow the visitor's device setting by default. Someone who has chosen dark across their whole phone has already told you what they prefer.

Then add a visible toggle and remember the choice on the next visit. The page should also arrive in the right theme, with no white flash before it settles — a small engineering detail that visitors notice immediately when it is missing.

The same care extends to what you send. Mail apps often apply their own dark treatment to confirmation emails, so logos and buttons are worth testing there too.

## Make it maintainable with tokens

A dark theme that is hand-painted page by page will drift. The fix is to name colours by role — background, surface, text, accent, border — and define each role once per theme. Every component then uses the role, never a fixed colour.

With that in place, a new landing page or product section works in both themes on the day it is built. This is one of the practical reasons to have [a design system](/journal/what-is-a-design-system) before the site grows.

## When to skip it

Some brands live in one mode. A jewellery site built on deep black, or an editorial site built on warm paper tones, can make a single theme a deliberate decision. One well-made theme is better than two half-finished ones. What does not work is leaving it undecided and letting the browser guess.

## The takeaway

Dark mode done properly is a designed theme: layered surfaces, retested contrast, adjusted brand colours and images, and a token system that keeps both themes in step. Follow the visitor's setting, give them a toggle, and make sure every embedded piece has been considered. If you cannot maintain two themes, choose one and do it well.

---

*Want a site that looks considered in light and in dark? Let's design both on purpose. [info@swiftloop.tech](mailto:info@swiftloop.tech) · WhatsApp +971 50 972 5199.*
