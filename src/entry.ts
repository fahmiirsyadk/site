import { Effect, Layer, Option } from 'effect'

import { Router } from '@effect/ui'
import { BrowserRouter, HtmlHydrate } from '@effect/ui/html'

import { App } from './App'
import { findPost, loadPost, prefetchPosts } from './content'
import { AppRoute } from './route'

// View post membaca isi post dari cache modul, jadi post di URL awal dimuat
// sebelum hydrate supaya DOM dari server bisa diadopsi apa adanya.
const bootPost = AppRoute.parse(window.location.pathname).pipe(
  Option.flatMap(route =>
    AppRoute.match(route, {
      Home: () => Option.none(),
      Section: () => Option.none(),
      Post: ({ params }) => findPost(params.section, params.slug),
      NotFound: () => Option.none(),
    }),
  ),
)
if (Option.isSome(bootPost)) {
  await loadPost(bootPost.value.slug)
}

const root = document.getElementById('root')
const state = document.getElementById('state')?.textContent
if (root === null || state === undefined || state === null) {
  throw new Error('the page has no #root or #state to hydrate')
}

const Main = HtmlHydrate.hydrate(
  App,
  Router.props(AppRoute),
  root,
  JSON.parse(state),
).pipe(Layer.provide(BrowserRouter.layer({ routes: AppRoute })))

Layer.launch(Main).pipe(Effect.runFork)

const idleFallbackMilliseconds = 1000
if ('requestIdleCallback' in window) {
  window.requestIdleCallback(prefetchPosts)
} else {
  globalThis.setTimeout(prefetchPosts, idleFallbackMilliseconds)
}
