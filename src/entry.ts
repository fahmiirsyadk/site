import { Option } from 'effect'
import { Runtime } from 'foldkit'
import { fromString as parseUrl } from 'foldkit/url'

import { prefetchPosts } from './content'
import { Model, init, preloadRoute, subscriptions, update, view } from './main'
import { Message } from './message'
import { adoptRenderedPost } from './renderedPost'
import { urlToAppRoute } from './route'
import './styles.css'

const application = Runtime.makeApplication({
  Model,
  init,
  update,
  view,
  subscriptions,
  container: document.getElementById('root'),
  routing: {
    onUrlRequest: request => Message.ClickedLink({ request }),
    onUrlChange: url => Message.ChangedUrl({ url }),
  },
  devTools: {
    Message,
  },
})

const bootUrl = Option.getOrThrow(parseUrl(window.location.href))
const bootRoute = urlToAppRoute(bootUrl)
if (Option.isNone(adoptRenderedPost(bootRoute))) {
  await preloadRoute(bootRoute)
}
Runtime.hydrate(application)

const idleFallbackMilliseconds = 1000
if ('requestIdleCallback' in window) {
  window.requestIdleCallback(prefetchPosts)
} else {
  globalThis.setTimeout(prefetchPosts, idleFallbackMilliseconds)
}
