---
title: "Image Optimisation for Product-Heavy Websites"
slug: "image-optimisation-product-heavy-websites"
description: "On a catalogue site, images are most of the download. A practical guide to sizing, formats, loading order and automation, without losing quality."
keywords: ["image optimisation", "ecommerce image optimisation", "product image performance", "website image formats"]
category: "Performance"
date: "2027-03-12"
readTime: "4 min"
image: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1600&q=80"
imageAlt: "Performance metrics dashboard"
---

![Performance metrics dashboard](https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1600&q=80)

# Image Optimisation for Product-Heavy Websites

On a catalogue site, images are usually most of what a visitor downloads. A jewellery store, a furniture range or a car inventory can carry hundreds of photographs, and how they are prepared decides whether the site feels immediate or sluggish. This is the checklist we work through, and the trade-offs behind each item.

## Where the weight comes from

Say a category page shows 48 products, and each photo went up exactly as the photographer delivered it, at 4 MB. That hypothetical page asks a phone for close to 200 MB in order to draw thumbnails a few centimetres wide. Nobody chose that. It happened because the upload step did no work.

Most image problems look like this one: the right picture at the wrong size, in the wrong format, loaded at the wrong moment.

## Size each image for the space it fills

A thumbnail in a grid, the main shot on a product page and a zoom view are three different jobs, and they need three different files. The practical method is to generate each image at several widths and let the browser choose the one that fits the screen. A phone receives a small file. A large desktop display receives a bigger one.

Zoom-level detail loads only when someone asks for it. For jewellery and watches, fine detail sells the piece — but only to the visitor who looks closely, so only that visitor should download it.

## Use modern formats and compress by eye

Formats such as WebP and AVIF usually produce noticeably smaller files than JPEG at the same visible quality. Current browsers handle them, and a JPEG can sit behind as a fallback.

Compression is a judgement, and one setting rarely suits a whole catalogue. A product on a plain white background compresses heavily without visible loss. Brushed metal, gemstones and fabric texture show artefacts much sooner and need a gentler setting. Set the level per category, and check the result on a real phone and on a good monitor.

## Load in the right order

- **The first visible image loads first** — the hero or main product shot gets priority and is never deferred.
- **Everything further down loads lazily** — fetched as the visitor scrolls towards it.
- **Every image reserves its space** — dimensions declared in advance, so the page does not jump as pictures arrive.
- **Images come from a delivery network** — cached and served from a location near the visitor.

Consistent aspect ratios across the catalogue make the third point easy, and they make a product grid look composed. These choices feed directly into the loading and stability scores search engines measure, which we explain in [our piece on Core Web Vitals](/journal/why-core-web-vitals-matter).

## Automate it at upload

A checklist that depends on staff remembering to resize pictures will not last. The work belongs in the system. Your team uploads one high-quality original. The pipeline produces every size and format, names the files sensibly, strips data the browser does not need, and keeps the original untouched.

Adding the five-hundredth product then takes the same effort as adding the fifth. The same pipeline can draft alt text from the image and the product record, in English and Arabic, for a person to approve — useful for search and for accessibility.

## Do not trade away quality

The aim is the smallest file that still looks right, which is a different target from the smallest file. For premium products, a soft or blotchy image costs more than a slow one.

So the order matters. Start with good photography — we have written about [photographing jewellery for the web](/journal/how-to-photograph-jewelry-for-the-web). Keep the originals. Optimise copies. If a category looks worse after optimisation, the setting is wrong and should be changed. The principle still holds.

## The takeaway

Product-heavy sites slow down one upload at a time. Size each image for the space it fills, use modern formats, load in the right order, and move the whole routine into the upload step so it happens every time. Done well, the catalogue loads quickly and the products still look the way they were photographed.

---

*Catalogue feeling heavy? We will audit your images and show you where the weight is. [info@swiftloop.tech](mailto:info@swiftloop.tech) · WhatsApp +971 50 972 5199.*
