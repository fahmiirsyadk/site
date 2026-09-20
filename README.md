# faah.me

Haskell + [Miso](https://haskell-miso.org) port of faah.me: a static site
rendered to `public/` by a native generator and hydrated in the browser from a
WASM bundle.

## Layout

| Path | What lives there |
| --- | --- |
| `app/Main.hs` | WASM entry point (`hs_start`), interactive reload, and the `miso` hydration call |
| `src/Site/` | the application: `App` wiring, model/update/view, routes, content queries, platform effects, widgets |
| `prerender/` | native binary that renders every route from the same views |
| `content/` | Markdown posts |
| `shaders/`, `scripts/` | GLSL sources and build-time tooling, including the native Haskell content/social generators |
| `generated/` | generated Haskell modules; gitignored, rebuilt by `make content` |
| `styles/input.css` | Tailwind entry point; output is `static/styles.css` |
| `static/` | fonts, images, favicon, and the no-build shell |
| `public/` | build output; gitignored. This directory is the deployable artifact |
| `dist-preview/` | gitignored live-preview snapshots; never deploy this directory |

## Social cards

`make social` runs the native `social` executable. It validates local banners and
`ogImage` values, renders the generated Open Graph PNGs, and writes the metadata
module consumed by the site. Generated cards live under the gitignored
`static/assets/social/` directory.

Cards are 1200×630: a deep-orange background carries a lighter-orange Bayer
dither of the post banner, with the title centered in Instrument Serif. Article
cards use the post title; the non-article fallback uses the site title, `Faah`.
Posts without a still banner use the same treatment over a procedural dithered
ramp. The card template is [scripts/social/card.svg](scripts/social/card.svg).

## Build

Run from the repository root. Each Makefile target crosses into the flake
shell it needs, so plain `make` is enough.

| Task | Command |
| --- | --- |
| Everything: build, optimize, prerender | `make all` |
| WASM build only | `make build` |
| Optimize an existing build | `make optim` |
| Prerender an existing output | `make prerender` |
| Native, social-generator, and preview tests | `make test` |
| Local preview on port 8080 | `make serve` |
| Production-parity live preview | `make watch-preview` |
| Interactive GHCi/WASM watch | `make watch` |
| CSS / content / social cards | `make css` / `make content` / `make social` |
| Social asset-safety tests | `make test` (`social-spec`) |
| Preview pipeline tests | `node --test scripts/watch-preview.test.mjs` |

The first run needs the Nix flake, one
`nix develop .#wasm --command npm ci` for the shader and CSS generators, and
network access for `make update`. Nothing has to be installed on the host
outside Nix. `.bb/AGENTS.md` carries the architecture notes and command
details; `.bb/MIGRATION.md` records the port from the PureScript/Foldkit site.

## Development modes

`make watch-preview` performs one cold build through the same serialized queue
used for edits. It stages a complete build and prerender under
`dist-preview/`, then serves `dist-preview/current` at
`http://127.0.0.1:8080`. A failed build or
prerender leaves the last successful snapshot serving (including across a
watcher restart) and the watcher stays alive; fix the input and save again.
CSS-only edits also run the staged build and prerender so the HTML asset stamp
matches the new stylesheet. This costs more than a stylesheet-only refresh.
Refresh the browser after a successful cycle.

The production sequence is explicit and ordered:

```text
make all              # update → build → optim → prerender → public/
make build optim prerender
```

The second form skips the package-index update. `build`, `optim`, and
`prerender` remain composable standalone targets; `make -j build optim
prerender` is serialized by the Makefile. `make watch-preview` uses the same
build/prerender order in an isolated output directory and intentionally skips
`optim` for a shorter edit cycle.

`make watch` runs the interactive WASM GHCi browser reload and watches the
application, content, content-core/compiler, prerender, script, and shader
source directories. CSS is a separate mode: run `make watch-css` in another terminal if
you want Tailwind to regenerate while using interactive GHCi. Do not run the
interactive watch and the preview server on port 8080 at the same time.
