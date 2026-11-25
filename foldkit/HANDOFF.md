# Foldkit migration handoff

As of 2026-11-26. Branch `foldkit`, last code commit `37eeb92`, nothing pushed.
The Haskell/Miso site it replaces is described in `../HANDOFF.md`.

## Done

- Routing, layout, theme, home, section and post pages, reading rail, document
  head, GitHub data.
- Published files: `feed.xml`, `sitemap.xml` and `robots.txt` (`src/feed.ts`,
  emitted by `plugins/contentPlugin.ts` in the client build only, so the dev
  server does not serve them).
- 404: `/404` is prerendered, then `plugins/notFoundPage.ts` moves it to
  `404.html`. Hydration replaces the path with the visited one.
- Dithered images (`src/dither`): one WebGL2 context per article, a 2D canvas
  per image, the image scaled to the dot grid with `createImageBitmap`, drawing
  stops after the reveal. Shaders are in `src/dither/shaders`; `../shaders` is
  now used by the Haskell build only.
- Social cards (`plugins/socialCards.ts`): the client build renders
  `plugins/social/card.svg` with `magick` into `assets/social` (the default
  card, one card per published post, `manifest.json`). A post's head always
  uses its card, as faah.me does: `ogImage` is validated and listed in the
  manifest only. `../src/Site/Meta.hs` (`postImage`) prefers `ogImage`;
  the live site, whose code is not in the repository, does not. `static/assets/social` is never published, so
  a stale Haskell card cannot reach the site. The template differs from
  `../scripts/social/card.svg`: the title is drawn twice, stroke then fill,
  because ImageMagick without librsvg ignores `paint-order`; and
  `plugins/social/fonts.conf` gives ImageMagick the fonts in `../static/fonts`.
  The dev server does not serve the cards.

## Remaining

1. Sea, Hollow, Scribble and page animations. Deferred until the live site's
   code is in the repository, so the widgets are not ported twice.
2. Social-card gaps from review: an unreadable image or a title with a
   control character fails with ImageMagick's error, which names neither post
   nor field (as in Haskell). No test covers title line spacing and centring,
   cover aspect and centre crop, the `localImages` order, alt text when posts
   share an image, animated banners left out of `localImages`, drafts' images
   kept in it, or `http://` assets counted as remote.

## Verified

Typecheck, 132 tests, lint and build at `37eeb92`. In headless Chrome with
software GL: covers in both themes, one inline image, the 404 at another path,
and no draws after the reveal.

Social cards, on top of `37eeb92`: typecheck, 158 tests, lint and build.
`dist/client/assets/social/default.png` and the four post cards are 1200x630
8-bit PNGs. With librsvg one sample title drawn in two passes is
pixel-identical to the Haskell template's. The image tags were compared with
the pages faah.me served on 2026-11-26. Its cards differ from these in 0.06 to
1.1% of the image (ImageMagick AE, 10% fuzz).

Not ported from the live head: `og:url` and the `ImageObject` form of the
JSON-LD image.

Not checked: Firefox, a real GPU, resizing, context loss, reduced motion in a
browser, load time against the previous dither, the Haskell build after the
banner change (`pendulum.webp`, `should-we-rely-on-llm.webp`).
`pendulum.png` stays because it is that post's `ogImage`.

## Commands

In `foldkit/`: `npm run typecheck`, `npm test`, `npm run lint`,
`npm run build`, `npm run preview`.
