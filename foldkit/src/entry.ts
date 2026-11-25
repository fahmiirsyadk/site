import { Option } from 'effect'
import { Runtime } from 'foldkit'
import { fromString as parseUrl } from 'foldkit/url'

import { Message, Model, init, preloadRoute, update, view } from './main'
import { urlToAppRoute } from './route'
import './styles.css'

const application = Runtime.makeApplication({
  Model,
  init,
  update,
  view,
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
await preloadRoute(urlToAppRoute(bootUrl))
Runtime.hydrate(application)
