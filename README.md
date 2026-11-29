# faah.me

A statically generated site built with [Effect UI](https://ui.effect.website)
and Effect. The components, their Schemas and Commands, the views, the
browser runtime and the pure build logic are written in PureScript and
compiled with Iris; TypeScript holds the entries, the content pipeline and the
platform glue.

## Getting started

```bash
npm install
npm run dev
```

## Building and previewing

```bash
npm run build
npm run preview
```

The build is one `vite build`. The `@effect/ui/html/HtmlServerVite` plugin
builds the client bundle into `dist/client`, builds the server bundle from
`app/entry.server.ts`, and prerenders every path that entry lists to
`<path>.html` (and `/404` to `404.html`).

## Layout

The repository is organised in three trees.

- **`src/`** holds PureScript only, grouped by feature: `view/`, `hollow/`,
  `sea/`, `dither/`, `scribble/`, `pages/` and `build/`, with the shared
  modules at the root. These modules contain no foreign imports.
- **`ffi/`** is the foreign boundary and a Spago package of its own
  (`site-ffi`). Each `Site.Ffi.*` module declares the foreign imports and
  foreign data types of one feature, together with the record types that
  cross the boundary. Its `.js` file re-exports the TypeScript implementation
  in the `.ffi.ts` file beside it. The WebGL renderers and their shaders live
  here as well. The `site` package depends on `site-ffi` and never the other
  way round.
- **`app/`** holds the TypeScript: the entries, the content and route
  Schemas shared with the build plugins, the stylesheet and the tests.

## PureScript

- **Components.** `Site.App` is the root component (route, theme, leave
  animation); `Site.HomePage` and `Site.PostPage` are its child pages. Each
  module defines its model, message and event Schemas, its Commands, its
  `init` and `update`, its subscriptions, its head entries and its view.
  `update` maps the current model and a message to the next model together
  with the Commands to run and the events to emit. `EffectUI.Component`
  (from `effect-ts-ui`) turns such a definition into an Effect UI component
  and provides the step helpers `stay`, `run` and `emit`.
- **Views.** `Site.View.*` draws every page: the shell, the home, section and
  post pages, the reading rail and the post body. A view is generic in its
  message type and receives the message constructors as a record from the
  component that draws it. `EffectUI.Html`, from the `effect-ts-ui` package
  of purescript-effect, composes the Effect UI element builders, events and
  mounts.
- **Runtime.** `Site.HollowMark`, `Site.SeaFooter`, `Site.DitherRoot`,
  `Site.DitherArticle`, `Site.ReadingBrowser` and `Site.ScribbleWidget` run
  the interactive widgets as scoped Effects over `Site.Dom`.
- **Head.** `Site.Head` derives the title, canonical link, meta tags and
  structured data of every route.
- **Build logic.** `Site.Markdown`, `Site.SocialCard`, `Site.PostSource` and
  `Site.Feed` hold the pure parts of the Vite plugins.

Iris compiles both packages into `output/`. TypeScript imports a compiled
module through the `#ps/*` subpath import (`#ps/Site.View.Shell` resolves to
`output/Site.View.Shell/index.js`), and the generated `index.d.ts` beside it
is the contract between the two languages. Foreign files reach TypeScript
through `#app/*` and `#ffi/*`, which resolve identically from the source tree
and from `output/`.

`npm run ps:check-ffi` checks every foreign import against its TypeScript
implementation. `foreign-types.json` maps the foreign data types (DOM nodes,
WebGL handles, Effect UI builders, components, Commands, routes) to the
TypeScript types they stand for.

The Effect bindings (`Eff`, `Scope`, `Stream`, `Option`, `Literal`,
`TaggedUnion`, `Schema`) and the tools `ps-effect-dts` and
`ps-effect-check-ffi` come from
[`purescript-effect`](https://github.com/fahmiirsyadk/purescript-effect),
pinned to one commit in both `spago.yaml` (`extraPackages` git) and
`package.json` (git dependency). To work on both at once, point them at a
local checkout with `path:` and `file:`. `npm run ps:build` runs before
`dev`, `build`, `test`, `typecheck` and `lint`: Iris, then the declaration
generator. The compiled modules share the root package scope, so the
`package.json` that Iris writes into `output/` is removed after the build.

## Learn more

- [Effect UI](https://ui.effect.website)
- [Effect](https://effect.website)
