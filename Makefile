.PHONY: all update content social shaders geometry css watch-css build optim prerender preview serve test watch watch-preview clean update-js build-js ghcup-update ghcup-build install-wasm-via-ghcup
.NOTPARALLEL:

# Two supported ways to run:
#   * plain `make all` from the host: every phase crosses into the flake shell
#     it needs (the WASM toolchain, the native shell for prerender/tests, and
#     the WASM shell again for Node/npm), so the host needs only `nix`;
#   * `nix develop .#wasm --command make all`: the WASM toolchain, Node and npm
#     are already on PATH, and the native phases cross into the default shell.
# GNU Make drops `#` as a comment in variable assignments, so the flake
# attribute needs `.\#wasm`.
WASM_SHELL   := nix develop .\#wasm --command
NATIVE_SHELL := nix develop . --command
GHCJS_SHELL  := nix develop .\#ghcjs --command

# Build output can be redirected to an isolated directory by the preview
# pipeline.  The default remains the deployable public/ tree.
OUTPUT_DIR       ?= public

WATCH_DIRS := app src content content-core content-compiler prerender scripts/content scripts/hollow scripts/shaders scripts/social shaders

ifeq ($(NIX_ENFORCE_NO_NATIVE),1)
WASM_RUN      :=
NODE_RUN      :=
GHCJS_RUN     :=
else
WASM_RUN      := $(WASM_SHELL)
NODE_RUN      := $(WASM_SHELL)
GHCJS_RUN     := $(GHCJS_SHELL)
endif

# Native phases always cross into the default flake shell: the host GHC cannot
# link against its GMP from inside the WASM shell, and the host needs only
# `nix`, not a GHC of its own. The shell evaluation is cached, so this is a few
# seconds, not a second toolchain build.
NATIVE_CABAL  := $(NATIVE_SHELL) cabal
NATIVE_RUNGHC := $(NATIVE_SHELL) runghc

CABAL_ARGS += --allow-newer=base,template-haskell --with-compiler=wasm32-wasi-ghc --with-hc-pkg=wasm32-wasi-ghc-pkg --with-hsc2hs=wasm32-wasi-hsc2hs --with-haddock=wasm32-wasi-haddock
RELEASE_CHANNEL := https://gitlab.haskell.org/haskell-wasm/ghc-wasm-meta/-/raw/master/ghcup-wasm-0.0.9.yaml
WASM_BOOTSTRAP := https://gitlab.haskell.org/haskell-wasm/ghc-wasm-meta/-/raw/master/bootstrap.sh

# `build` replaces the selected output directory, and the prerender executable
# is native-only.  Keep the standalone targets composable: `optim` consumes an
# existing build and `prerender` consumes an existing assembled output.  The
# explicit recipes below own production/preview ordering; the global
# .NOTPARALLEL also makes `make -j build optim prerender` safe.
all: update
	+$(MAKE) build OUTPUT_DIR="$(OUTPUT_DIR)"
	+$(MAKE) optim OUTPUT_DIR="$(OUTPUT_DIR)"
	+$(MAKE) prerender OUTPUT_DIR="$(OUTPUT_DIR)"

js: update-js build-js

update:
	$(WASM_RUN) wasm32-wasi-cabal update

# Parses content/*.md into generated/Site/Content/Generated.hs, embeds the
# shaders, packs the hollow mesh, then generates the social cards/manifest.
# Keeping social after the native compiler makes the normal content pipeline
# order explicit; the standalone social target remains available below.
content: shaders geometry
	$(NATIVE_CABAL) run exe:content-compiler
	$(NATIVE_CABAL) run exe:social

social:
	$(NATIVE_CABAL) run exe:social

shaders:
	$(NODE_RUN) node scripts/shaders/generate.mjs

geometry: generated/Site/Widgets/HollowGeometry.hs

# Site.HollowGeometry is the only owner of the mesh; the native generator
# packs what it exports. Regenerate only when either side changed, so the
# generated module does not force a rebuild on every `make content`.
generated/Site/Widgets/HollowGeometry.hs: src/Site/HollowGeometry.hs scripts/hollow/Generate.hs
	$(NATIVE_RUNGHC) -isrc scripts/hollow/Generate.hs

css:
	$(NODE_RUN) npm run build:css

watch-css:
	$(NODE_RUN) npm run watch:css

repl: content css update
	$(WASM_RUN) wasm32-wasi-cabal repl app -finteractive --repl-options='-fghci-browser -fghci-browser-port=8080'

watch: content
	$(WASM_RUN) ghciwatch --after-startup-ghci :main --before-reload-ghci 'make content' --after-reload-ghci :main $(foreach dir,$(WATCH_DIRS),--watch $(dir)) --debounce 50ms --command 'wasm32-wasi-cabal repl app -finteractive --repl-options="-fghci-browser -fghci-browser-port=8080"'

# Production-parity live preview.  The Node queue owns the cold start as well
# as rebuilds, so a source edit arriving during the initial build is coalesced
# instead of starting a second make process.  Each cycle writes an isolated
# OUTPUT_DIR and publishes it only after build + prerender both succeed.
watch-preview:
	$(NODE_RUN) node scripts/watch-preview.mjs

# Build into OUTPUT_DIR.  `static/.` preserves the shell's directory contents
# while avoiding a nested static/ directory in the assembled output.
build: content css
	$(WASM_RUN) bash -c 'set -e; \
		wasm32-wasi-cabal build exe:app; \
		rm -rf -- "$(OUTPUT_DIR)"; \
		mkdir -p -- "$(OUTPUT_DIR)"; \
		cp -R static/. "$(OUTPUT_DIR)/"; \
		my_wasm=$$(wasm32-wasi-cabal list-bin app | tail -n 1); \
		$$(wasm32-wasi-ghc --print-libdir)/post-link.mjs --input $$my_wasm --output "$(OUTPUT_DIR)/ghc_wasm_jsffi.js"; \
		cp -v $$my_wasm "$(OUTPUT_DIR)/app.wasm"'

# Optimization consumes the selected assembled output.  It intentionally does
# not depend on build so `make build optim prerender` does not compile twice.
optim:
	$(WASM_RUN) bash -c 'set -e; \
		wasm-opt -all -O2 "$(OUTPUT_DIR)/app.wasm" -o "$(OUTPUT_DIR)/app.wasm"; \
		wasm-tools strip -o "$(OUTPUT_DIR)/app.wasm" "$(OUTPUT_DIR)/app.wasm"'

# Native. Renders public/<route>/index.html plus sitemap.xml, robots.txt and
# 404.html from the shared views. Run after `make build` (which replaces
# OUTPUT_DIR) and after `make optim` when the optimized WASM should be what the
# generated pages load.
prerender: content
	$(NATIVE_CABAL) run exe:prerender -- "$(OUTPUT_DIR)"

# A fast, ordered preview cycle.  The two recursive makes are recipe lines,
# so GNU Make's -j setting cannot overlap them.  Preview deliberately omits
# optim for a shorter edit cycle; `make all` remains the shipping path.
preview:
	+$(MAKE) build OUTPUT_DIR="$(OUTPUT_DIR)"
	+$(MAKE) prerender OUTPUT_DIR="$(OUTPUT_DIR)"

serve:
	@if [ ! -f public/app.wasm ] || [ ! -f public/index.js ] || [ ! -f public/styles.css ]; then \
		$(MAKE) all; \
	elif [ ! -f public/404.html ]; then \
		$(MAKE) prerender; \
	fi
	$(WASM_RUN) http-server public -p 8080 -c-1

# Native and generator/pipeline regressions, no browser.
test: content
	$(NATIVE_CABAL) test
	$(NODE_RUN) node --test scripts/watch-preview.test.mjs

clean:
	rm -rf -- dist-newstyle public dist-preview

update-js:
	$(GHCJS_RUN) cabal update --with-ghc=javascript-unknown-ghcjs-ghc --with-hc-pkg=javascript-unknown-ghcjs-ghc-pkg

build-js: content css
	$(GHCJS_RUN) bash -c 'set -e; \
		cabal build exe:app --with-ghc=javascript-unknown-ghcjs-ghc --with-hc-pkg=javascript-unknown-ghcjs-ghc-pkg; \
		cp -v ./dist-newstyle/build/javascript-ghcjs/ghc-9.12.2/*/x/app/build/app/app.jsexe/all.js .; \
		rm -rf public; \
		cp -rv static public; \
		bunx --bun swc ./all.js -o public/index.js'

ghcup-update:
	cabal update $(CABAL_ARGS)

ghcup-build: | install-wasm-via-ghcup ghcup-update
	. ~/.ghc-wasm/env && \
		cabal build $(CABAL_ARGS)

install-wasm-via-ghcup:
	curl $(WASM_BOOTSTRAP) | SKIP_GHC=1 sh
	. ~/.ghc-wasm/env && \
		ghcup config add-release-channel $(RELEASE_CHANNEL) && \
		ghcup install ghc --set wasm32-wasi-9.15 -- $$CONFIGURE_ARGS
