# Foldkit migration handoff

As of 2026-11-26. Branch `foldkit`, last code commit `37eeb92`, nothing pushed.
The Haskell/Miso site it replaced is in the history before this file moved to
the repository root; its handoff was the root `HANDOFF.md` at `8362444`.

## Done

- Routing, layout, theme, home, section and post pages, reading rail, document
  head, GitHub data.
- Published files: `feed.xml`, `sitemap.xml` and `robots.txt` (`src/feed.ts`,
  emitted by `plugins/contentPlugin.ts` in the client build only, so the dev
  server does not serve them).
- 404: `/404` is prerendered, then `plugins/notFoundPage.ts` moves it to
  `404.html`. Hydration replaces the path with the visited one.
- Dithered images (`src/dither`): one WebGL2 context per article, a 2D canvas
  per image, the image scaled to the dot grid with `createImageBitmap`. The look
  and the loop are live's: `shaders/dithered-image.frag` ported to GLSL 300 es
  (4x4 Bayer texture, animated noise and flicker on the threshold, edge fade,
  loading noise stepping at 20 fps, rank-based 900 ms reveal, ink from
  `--dither-ink` refreshed on theme change), one dot per device pixel at a
  ratio clamped to 1..2 as `Site.Canvas.rasterLayout`. The loop keeps
  drawing after the reveal at most every 50 ms (`shouldDrawFrame`), pauses
  off screen and resumes in view, and draws one frame per invalidation under
  reduced motion. Resize, theme change, upload and coming into view draw at
  once, as live's `redrawNow`. Shaders are in `src/dither/shaders`;
  the old top-level `shaders/` went with the Haskell build.
- Social cards (`plugins/socialCards.ts`): the client build renders
  `plugins/social/card.svg` with `magick` into `assets/social` (the default
  card, one card per published post, `manifest.json`). A post's head always
  uses its card, as faah.me does: `ogImage` is validated and listed in the
  manifest only. `../src/Site/Meta.hs` (`postImage`) prefers `ogImage`;
  the live site, whose code is not in the repository, does not. `static/assets/social` is never published, so
  a stale Haskell card cannot reach the site. The template differs from
  `../scripts/social/card.svg`: the title is drawn twice, stroke then fill,
  because ImageMagick without librsvg ignores `paint-order`; and
  `plugins/social/fonts.conf` gives ImageMagick the fonts in `static/fonts`.
  The dev server does not serve the cards.

- Sea footer (`src/sea`, ported from `site-live`): the shaders started as
  `../../site-live/shaders/sea-*`, with live's world mode removed, since it
  made the scene shader take seconds to link; `simulation.ts` is
  `Site.Sea`; `webgl.ts` and `footer.ts` are `Site.Widgets.Sea` with the
  parts of `Gl.hs`, `Browser.hs` and `FrameLoop.hs` it uses. Mounted by the
  `SeaFooter` Mount on `#sea-canvas` in `src/view/shell.ts`; its scope ends
  with the canvas (the 404 page), which releases the context. `data-sea` on
  the canvas reports `starting`, `retrying`, `ready`, `lost` or `failed`.
  Lost context stops drawing; a restored one is rebuilt. The lab link's
  hover and focus (`labLink` in the Model, reset on every route) drive
  `data-lab-interaction` on the footer and the hollow mark.

- Hollow mark (`src/hollow`, ported from `site-live`): `geometry.ts` is
  `Site.HollowGeometry`, `mesh.ts` the packing of `scripts/hollow/Generate.hs`
  and the widget's decoder, `simulation.ts` is `Site.Hollow` with
  `Site.Canvas`'s raster layout, `webgl.ts` and `mark.ts` are
  `Site.Widgets.Hollow`. The shaders are byte copies of
  `../../site-live/shaders/hollow-mark.*`, run on a WebGL2 context.
  `plugins/hollowMesh.ts` generates `/hollow-mesh.bin` in the build (and
  serves it in dev); `src/head.ts` preloads it. Mounted by the `HollowMark`
  Mount on the header canvas in `src/view/shell.ts`. `data-hollow` reports
  `starting`, `retrying`, `ready`, `lost` or `failed`; `data-dragging` drives
  the grab cursor. Lost context stops drawing; a restored one is rebuilt.

- Scribble (`src/scribble`, ported from `site-live`): `plan.ts` is
  `Site.Scribble` (the four variants, the no-repeat choice, the 2.8 s
  keyframes); `widget.ts` is `Site.Widgets.Scribble`, run by the
  `RandomScribble` Mount on the home page's "thinking about". One Web
  Animations cycle at a time, the next variant staged when it finishes;
  reduced motion (read once at mount, as live) shows one variant fully
  drawn. Leaving the page cancels the running cycle. There is no GL context,
  so there is no context loss to handle; it does not pause off screen or in
  a hidden tab, as live does not.
- Page animations, from `site-live/styles/input.css`: the entrance sequence
  (`reveal-step-1..4` on the same regions as live, the reading rail
  included, `reveal-prose` on the post body) and the route leave. A link to another page sets
  `navigation: Leaving` (`src/navigation.ts`), which the shell writes as
  `data-route-motion="leaving"`; `WaitBeforeNavigation` waits
  `routeLeaveMilliseconds` (250, skipped under reduced motion) before
  history is pushed. A newer click, back/forward or a link to the shown page
  supersedes a pending wait through `navigationRevision`. Unlike live, a
  link to the page already shown still pushes history at once (the earlier
  Foldkit behaviour, which fragment links rely on). The old `entering` phase
  is gone, as in live. `#content-scroll` reserves its scrollbar gutter.

- Gaps against `site-live`: the dot-grid placeholder
  (`.js .dithered-image::after`, 0.28 opacity in `--dither-ink` until
  `data-dither-ready` or `data-dither-fallback`; the source image is
  `pointer-events: none` meanwhile). `Meta.imageDetails` (width, height, MIME,
  alt) drives `og:image:width/height/type/alt` and `twitter:image:alt`, which
  are left out when it is `None`, and the JSON-LD image is an `ImageObject`
  (url, contentUrl, width, height, encodingFormat, caption). `og:url` was
  already written by the document, not by `src/head.ts`.
- Social-card failures are `SocialCardError` (`plugins/socialCardError.ts`):
  post slug, field (`title`, `banner`, `ogImage` or `card`), problem, and the
  underlying error as `cause`. A title with a character XML cannot carry is
  refused before ImageMagick runs. The post `lab/fear` has its card at
  `assets/social/lab/fear.png`; it is in the `lab` section, not `thought`.

- Progressive post body (`site-live` `Site.PostBody`): `plugins/markdown.ts`
  renders the post as slices of top-level blocks (`plugins/slices.ts`: the
  first 4 blocks, then 6 each; a block is balanced by token nesting, so a
  list, a fence and the whole footnote section stay in one slice and heading
  ids and the toc are those of the whole body). `Post.slices` replaces
  `Post.html`; the view renders one `div.post-slice` (`display: contents`)
  per visible slice. The Model's `postReveal` is `Complete` (generation zero,
  so prerendering and hydration render every slice) or `Revealing { shown }`
  (set to 1 on in-app navigation to a post). The `postReveal` subscription
  runs only while a loaded post has slices left, restarts with
  `pageGeneration`, and sends `ElapsedPostSliceInterval` every 60 ms
  (`postSliceMilliseconds`); leaving the post ends it. A route with a
  heading fragment starts `Complete`: live has no fragment scrolling at all,
  here a hash link must find its heading. `adoptRenderedPost` reads the
  slices back from the server markup.

## Remaining

1. Image details are always known here, since a post always uses its own card;
   the `None` case has no producer until a remote `ogImage` override exists.
   Live leaves the details out for such an override.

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

Gaps against live, in a copy of `foldkit/` beside `site-live`'s `content`,
`static` and `shaders`: typecheck, `npm run lint`, `oxlint plugins`, build,
and 276 of 276 tests. The new social-card and placeholder tests failed before
the change (ImageMagick's own message on a title with U+0001 and on a cut
PNG; the stylesheet without the rule). The built page `lab/fear/` has
`og:url`, `og:image:width/height/type/alt` and an `ImageObject`; the built CSS
has the placeholder rule; `dist/client/assets/social/lab/fear.png` exists.

Not checked (gaps): the placeholder in a browser (only the stylesheet text and
built CSS), `og:image` tags against faah.me after deploy, a remote `ogImage`.

Dither look and loop, in a copy of `foldkit/` beside `site-live`'s `content`,
`static` and `shaders`: typecheck, lint, build, 282 of 282 tests; glslang accepts
`image.frag`. The tests for the
loop drawing after the reveal and for the 50 ms gate failed before the change;
the hidden and reduced-motion tests describe behaviour the old loop already
had and passed before it. The old test that drawing stops after the reveal
was replaced.

Dither tests also pin the ink refresh on theme change, the reveal starting at first visible draw, and the Bayer matrix (mutation-checked).

Not checked, dither: the shader rank constants under test, the look in a browser beside live, the built page in a browser,
frame rate on a real GPU, Firefox, context loss after this change.

Not checked: Firefox, a real GPU, resizing, context loss, reduced motion in a
browser, load time against the previous dither, the Haskell build after the
banner change (`pendulum.webp`, `should-we-rely-on-llm.webp`).
`pendulum.png` stays because it is that post's `ogImage`.

Sea, in a copy of `foldkit/` beside `site-live`'s `content`, `static` and
`shaders` (this checkout had no `../content`): typecheck, lint, build, and
200 of 201 tests; `content.test.ts` fails there because `site-live`'s posts
differ. In headless Chrome with SwiftShader on the build: `data-sea` reaches
`ready`, light, dark, lab hover and reduced motion draw; reduced motion
draws one frame and one more per theme toggle; a smaller window stops the
frames; `loseContext` gives `lost` and no draws, `restoreContext` gives
`ready` again; going to a 404 path removes the canvas and releases the
context.

Sea not checked: Firefox, Safari, a real GPU, a device pixel ratio above 1,
touch, dragging in a browser, `visibilitychange` in a browser, running out
of context retries in a browser, a side-by-side with the live site, and the
footer colours, which stay this shell's (`bg-transparent`, `dark:bg-ink`)
instead of live's `bg-paper dark:bg-night`.

Hollow, in the same kind of copy beside `site-live`'s `content`, `static`
and `shaders`: typecheck, lint, `oxlint plugins`, build, and 244 of 245 tests
(`content.test.ts` as above). The built `hollow-mesh.bin` is byte-identical
to the one `scripts/hollow/Generate.hs` writes (sha256 `7f5888d4…660b`,
pinned in `mesh.test.ts`). In headless Chrome with SwiftShader on the build:
`data-hollow` reaches `ready`; light, dark, lab hover (grey), dragging and
reduced motion draw; the canvas backs at 64 and 128 pixels at ratio 1 and 2;
reduced motion draws one frame, none on a theme toggle, one on lab hover;
scrolling the header away stops the draws; `loseContext` gives `lost` and no
draws, `restoreContext` `ready` again; the mark survives moving between pages
and is removed, its context released, on a 404 reached in the app.

Hollow not checked: Firefox, Safari, a real GPU, touch, `visibilitychange`
in a browser, running out of context retries in a browser, a change of
device pixel ratio after load (neither live nor this port listens for one),
a side-by-side with the live site.

Scribble and page animations, in the same kind of copy beside `site-live`'s
`content`, `static` and `shaders`: typecheck, `npm run lint`,
`oxlint plugins`, build, and 264 of 265 tests (`content.test.ts` as above).
A test without the cancel on cleanup fails. In headless Chrome with
SwiftShader on the build: the scribble draws a variant, a new one after a
cycle, and holds at most two `Animation`s over 12 s; under reduced motion it
shows one variant at offset 0 with no animation; leaving home removes it;
the reveal delays are 0/80/160/240 ms and the prose 240/300/360 ms, and
`none` under reduced motion; a click shows `leaving`, then `/thought/` at
`idle` about 230 ms later; under reduced motion it navigates at once; back,
forward and clicks between home and sections all land on the right page.

Scribble and page animations not checked: Firefox, Safari, a real GPU, a
side-by-side with the live site, a change of the reduced-motion setting
while a page is open (neither live nor this port listens). In SwiftShader
some popstate renders took up to 3 s, on pages without the scribble as
well; I did not find out why.

Progressive post body, in a copy beside `site-live`'s `content`, `static` and
`shaders`: typecheck, `npm run lint`, `oxlint plugins`, build, and 301 of 301
tests. Each new test fails when the behaviour it covers is broken: direct
load revealing progressively (render, story and scene tests), navigation
showing everything at once, ticks that never stop, a slice size of 5, a first
tick with no wait. The built `thought/chaotic-pendulum/index.html` holds
every slice.

Progressive post body not checked: a real browser (hydration of the slice
wrappers, the 60 ms cadence on screen, a hash link into a later slice, the
reading rail and a dithered image in a slice that appears late; the dither
mount of a late image is only tested against a fake observer), the typography
rules that use `.prose > ...` (the wrapper `div`s sit between `.prose` and
its blocks; first and last margins and the reveal delays were restated for
them), Firefox and Safari.

## Commands

At the repository root: `npm run typecheck`, `npm test`, `npm run lint`,
`npm run build`, `npm run preview`.
