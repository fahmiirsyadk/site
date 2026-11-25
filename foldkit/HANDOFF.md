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

## Remaining

1. Sea, Hollow, Scribble and page animations. Deferred until the live site's
   code is in the repository, so the widgets are not ported twice.
2. Social cards. The generator is `../scripts/social` (Haskell, ImageMagick).
   `/assets/social/default.png` is referenced by the head but the Foldkit build
   does not produce it: needed before release.

## Verified

Typecheck, 132 tests, lint and build at `37eeb92`. In headless Chrome with
software GL: covers in both themes, one inline image, the 404 at another path,
and no draws after the reveal.

Not checked: Firefox, a real GPU, resizing, context loss, reduced motion in a
browser, load time against the previous dither, the Haskell build after the
banner change (`pendulum.webp`, `should-we-rely-on-llm.webp`).
`pendulum.png` stays because it is that post's `ogImage`.

## Commands

In `foldkit/`: `npm run typecheck`, `npm test`, `npm run lint`,
`npm run build`, `npm run preview`.
