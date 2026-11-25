import { Effect, Option } from 'effect'
import { Server } from 'foldkit/experimental'
import type {
  DocumentAssets,
  RenderedApplication,
} from 'foldkit/experimental/server'
import { fromString as parseUrl } from 'foldkit/url'

import { notFoundPath } from './config'
import { headMarkup } from './head'
import { init, preloadRoute, view } from './main'
import { prerenderPaths as sitePaths } from './prerender'
import { urlToAppRoute } from './route'

export const prerenderPaths: ReadonlyArray<string> = [
  ...sitePaths,
  notFoundPath,
]

export const renderDocument = (
  application: RenderedApplication,
  assets: DocumentAssets,
): string => {
  const canonical = Option.getOrThrow(
    Option.fromUndefinedOr(application.canonical),
  )
  const route = urlToAppRoute(Option.getOrThrow(parseUrl(canonical)))
  return Server.renderDocument(application, assets, {
    head: headMarkup(route),
  })
}

export const renderPage = async (
  request: Request,
): Promise<Server.EntryResult> => {
  const url = Option.getOrThrow(parseUrl(request.url))
  await preloadRoute(urlToAppRoute(url))
  const application = await Effect.runPromise(
    Server.renderToString({ routing: {}, init, view }, { url: request.url }),
  )
  return Server.Rendered(application)
}
