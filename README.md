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

## Learn more

- [Effect UI](https://ui.effect.website)
- [Effect](https://effect.website)
