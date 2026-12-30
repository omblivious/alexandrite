# Changelog

## 0.8.21 — 2026-12-30

### Features

**Inline embeds for external post URLs (RES-style)**

- New embeddable-URL detection in `src/lib/feeds/posts/post-utils.ts` (`getEmbeddableContent`), returning `{src, aspectRatio, provider, kind}`.
- New responsive embed component `src/lib/UrlEmbed.svelte` supporting three kinds: `iframe`, native `video`, and Bluesky widget.
- `PostContent.svelte` renders the embed for embeddable post URLs; `PostLayout.svelte` counts embeddable URLs as expandable content (with a video icon on the expand button).
- Providers: **YouTube** (watch/shorts/live/embed/youtu.be → privacy-enhanced `youtube-nocookie.com`), **Vimeo**, **RedGifs** (`/watch/`, `/ifs/` → ifr iframe), **media.fedinsfw.app** (native `<video>`), **Twitter/X**, and **Bluesky** (oEmbed/JS-widget based, with handle resolution).

**RedGifs playback fix (hotlink guard)**

- Root cause: `media.redgifs.com` is behind a CDN77 hotlink guard that 403s requests with a foreign `Referer`; the browser media stack couldn't reliably suppress it.
- Fix: new same-origin proxy route `src/routes/api/redgifs/video/+server.ts` — validates `?url=` against `https://media.redgifs.com/`, streams the mp4 with Range/Content-Range passthrough, fetches server-side with no Referer. `UrlEmbed.svelte` points `<video>` at the proxy instead of the direct CDN URL.

**Collapse cross-posts in feeds (upstream issue #86)**

- `post-utils.ts`: new `collapseCrossPosts(postViews)` — groups by `post.url`, keeps the oldest per URL (lemmy-ui behaviour), attaches duplicates as `crossPosts`; null-url text posts pass through.
- `content-views.ts`: optional `crossPosts` field on `ContentViewPost`.
- `post-loader.ts`: collapses before mapping, so community/user/overview feeds all get collapsed lists.
- `PostFeed.svelte`: passes `crossPosts` to `PostLayout`, whose existing "Cross-posted to:" section now shows in feeds.
- `search/+page.svelte`: fixed `.map(postViewToContentView)` → arrow wrapper (new optional param collided with the map index).

**Auto-expand comment replies (upstream issue #116)**

- New `autoExpandComments` setting in `settings-context.ts`, default **off**; wired via `auto-expand-comments` store in `[instance]/+layout.svelte`; toggle added to `settings/+page.svelte`.
- `PostPage.svelte`: `autoExpandPass()` scans loaded comments for `counts.child_count > 0`, skips already-attempted ids (terminating Set) and in-flight loads, calls existing `expandComment`; runs on mount, after each comment page load, and after each manual expand (recursive, bounded by API `max_depth: 3`). Manual chevron collapse untouched.

### Tests & verification

- Unit tests grew 12 → 22 (`post-utils.test.ts`: embeddable detection incl. all providers; cross-post collapsing: oldest-wins, first-kept, no-dupes no-op, 3-way collapse). All 22 pass; svelte-check 0 errors / 0 warnings (caught one real bug: `child_count` lives on `CommentView.counts`, not `comment`).
- Shipped twice to the prod Docker image (`ghcr.io/sheodox/alexandrite:latest`, containers behind Caddy) and verified on :3000 (app shell 200; proxy route 206 video/mp4, 400 on non-redgifs URLs).

### Notes

- Pre-existing prettier CRLF warnings on Windows checkout are unrelated to these changes.
- Vite's watcher on the Docker Desktop mount can serve stale modules; dev server restart needed after edits in some cases.
