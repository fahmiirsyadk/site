# faah.me

A statically generated site built with [Effect UI](https://ui.effect.website)
and Effect. The views, the browser runtime and the pure build logic are
written in PureScript (`ps/`, compiled with Iris); TypeScript holds the
Schemas, the component definitions and the platform glue.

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
`src/entry.server.ts`, and prerenders every path that entry lists to
`<path>.html` (and `/404` to `404.html`).

## PureScript

The PureScript sources live in `ps/src/Site/**.purs` and compile with Iris.
TypeScript modules import the compiled output (`ps/output/<Module>/index.js`)
directly, and the generated `index.d.ts` beside it is the contract between
the two languages.

- **Views.** `Site.View.*` draws every page: the shell, the home, section and
  post pages, the reading rail and the post body. A view is generic in its
  message type and receives the message constructors as a record, so the
  message Schemas remain the single definition in TypeScript. `Site.Html`
  binds the Effect UI element builders, events and mounts.
- **Runtime.** `Site.HollowMark`, `Site.SeaFooter`, `Site.DitherRoot`,
  `Site.DitherArticle`, `Site.ReadingBrowser` and `Site.ScribbleWidget` run
  the interactive widgets as scoped Effects over `Site.Dom`. WebGL calls are
  reached through foreign imports.
- **Commands.** `Site.AppCommand`, `Site.HomeCommand` and `Site.PostCommand`
  hold what each Command does; `Site.Browser` is the browser access they use.
- **Build logic.** `Site.Markdown`, `Site.SocialCard` and `Site.PostSource`
  hold the pure parts of the Vite plugins.

Foreign imports are written as `.ffi.ts` files and re-exported from a `.js`
file of the same module, so that `npm run ps:check-ffi` can check each one
against its TypeScript implementation. `ps/foreign-types.json` maps the
foreign data types (DOM nodes, WebGL handles, Effect UI builders, routes) to
the TypeScript types they stand for.

The Effect bindings (`Eff`, `Scope`, `Stream`, `Option`, `Literal`,
`TaggedUnion`, `Schema`) and the tools `ps-effect-dts` and
`ps-effect-check-ffi` come from
[`purescript-effect`](https://github.com/fahmiirsyadk/purescript-effect),
pinned to one commit in both `ps/spago.yaml` (`extraPackages` git) and
`package.json` (git dependency). To work on both at once, point them at a
local checkout with `path:` and `file:`. `npm run ps:build` runs before
`dev`, `build`, `test`, `typecheck` and `lint`: Iris, then the declaration
generator.

## Learn more

- [Effect UI](https://ui.effect.website)
- [Effect](https://effect.website)
