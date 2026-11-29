import { Effect, Layer, Option } from 'effect'

import { Router } from '@effect/ui'
import { BrowserRouter, HtmlHydrate } from '@effect/ui/html'

import { loadPost, prefetchPosts } from '#ffi/Content.ffi.ts'
import { app } from '#ps/Site.App'
import { postAtPath, publishedPosts } from '#ps/Site.Content'
import { appRoutes } from '#ps/Site.Route'

const bootPost = postAtPath(window.location.pathname)
if (Option.isSome(bootPost)) {
  await loadPost(bootPost.value.slug)
}

const root = document.getElementById('root')
const state = document.getElementById('state')?.textContent
if (root === null || state === undefined || state === null) {
  throw new Error('the page has no #root or #state to hydrate')
}

const Main = HtmlHydrate.hydrate(
  app,
  Router.props(appRoutes),
  root,
  JSON.parse(state),
).pipe(Layer.provide(BrowserRouter.layer({ routes: appRoutes })))

Layer.launch(Main).pipe(Effect.runFork)

const idleFallbackMilliseconds = 1000
if ('requestIdleCallback' in window) {
  window.requestIdleCallback(() => prefetchPosts(publishedPosts))
} else {
  globalThis.setTimeout(
    () => prefetchPosts(publishedPosts),
    idleFallbackMilliseconds,
  )
}
