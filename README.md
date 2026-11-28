# faah.me

A statically generated site built with [Effect UI](https://ui.effect.website)
and Effect, with some pure logic in PureScript (`ps/`, compiled with Iris).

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

Pure logic and the Command bodies live in `ps/src/Site/**.purs`, compiled
with Iris (`spago.yaml` still lists the
packages). Each TypeScript module that uses one re-exports it with an explicit
type annotation; that annotation is the contract against the generated
`ps/output/*/index.d.ts`.

- The Effect bindings (`Eff`, `Option`, `Literal`, `TaggedUnion`, `Schema`)
  and the tools `ps-effect-dts` and `ps-effect-check-ffi` come from
  [`purescript-effect`](https://github.com/fahmiirsyadk/purescript-effect),
  pinned to one commit in both `ps/spago.yaml` (`extraPackages` git) and
  `package.json` (git dependency). To work on both at once, point them at a
  local checkout with `path:` and `file:`.
- `npm run ps:build` runs before `dev`, `build`, `test`, `typecheck` and
  `lint`: Iris, then the `.d.ts` generator. `npm run ps:check-ffi` checks
  each FFI export against its TypeScript implementation.
- `Site.AppCommand`, `Site.HomeCommand` and `Site.PostCommand` hold what
  each Command does; `Site.Browser` is the browser access they use,
  implemented in `Browser.ffi.ts`.

## Learn more

- [Effect UI](https://ui.effect.website)
- [Effect](https://effect.website)
