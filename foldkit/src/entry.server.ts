import { Effect, Option } from 'effect'
import { Server } from 'foldkit/experimental'
import type {
  DocumentAssets,
  RenderedApplication,
} from 'foldkit/experimental/server'
import { fromString as parseUrl } from 'foldkit/url'

import { publishedPosts } from './content'
import { headMarkup, pageHeadOfCanonical } from './head'
import { init, preloadRoute, view } from './main'
import { AppRoute, routePath, urlToAppRoute } from './route'

export const renderDocument = (
  application: RenderedApplication,
  assets: DocumentAssets,
): string =>
  Server.renderDocument(application, assets, {
    head: headMarkup(pageHeadOfCanonical(application.canonical)),
  })

export const prerenderPaths: ReadonlyArray<string> = [
  routePath(AppRoute.Home()),
  ...publishedPosts.map(post =>
    routePath(AppRoute.Post({ section: post.section, slug: post.slug })),
  ),
]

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
