# SwiftLoop Journal — publishing and the Supabase copy

## How the journal is published now

The markdown files in `content/articles/` are the source of truth, and the site
no longer needs the database to show them. One script builds everything:

```bash
node scripts/prerender.mjs
```

For every article whose `date:` has arrived (Dubai time) it writes:

- `journal/<slug>/index.html` — the full static article page
- `journal/articles.json` — the list the `/journal` page reads (search, topics, load more)
- the first twelve cards inside `journal/index.html`, so the list is in the HTML itself
- `sitemap.xml` and `feed.xml`
- `supabase/sync.sql` — an optional upsert that brings the database copy in line

Articles dated in the future produce nothing at all: no page, no list entry, no
sitemap line, no feed item. Running the script twice on the same day changes no
files. Preview another day with `PRERENDER_TODAY=YYYY-MM-DD node scripts/prerender.mjs`
(then run it again without the variable to put things back).

## Scheduling (how queued posts go live by themselves)

`.github/workflows/journal.yml` runs the script every morning at 09:10 Dubai time
and commits whatever changed. A commit to `main` is a deploy, so an article dated
for a Friday goes live that Friday morning with no one touching anything. On days
with nothing due there is no commit.

To queue a new article: add a markdown file to `content/articles/` with a future
`date:` and push. To move one, change its `date:`. To release one early, set its
date to today and run the workflow by hand from the Actions tab.

To see the queue: `grep "^date:" content/articles/*.md | sort -t: -k3 | tail -25`

## Do not run `scripts/generate-seed.mjs`

That older script holds a fixed list of the first 75 slugs and **re-dates every
article** it knows about. Running it now would shuffle published dates and drop
the newer articles from its output. It is kept for reference only.

## The database copy (optional)

`article.html` (the fallback for a `/journal/<slug>` without a static page) and
the journal list's fallback still read `public.swiftloop_articles` through the
public anon key. Every live article has a static page, so the fallback is rarely
reached. To keep the table in step anyway, paste `supabase/sync.sql` into the
Supabase SQL editor now and then; it is safe to re-run. Row Level Security only
returns rows where `published = true` and `published_at <= now()`, so queued rows
stay hidden there too.

- **Hide a row instantly:** set `published = false`.
- **First-time setup of the table:** run [`schema.sql`](schema.sql), then `sync.sql`.
