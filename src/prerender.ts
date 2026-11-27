import { publishedPosts } from './content'
import { type AppRoute, routePath, siteRoutes } from './route'

export const prerenderRoutes: ReadonlyArray<AppRoute> =
  siteRoutes(publishedPosts)

export const prerenderPaths: ReadonlyArray<string> =
  prerenderRoutes.map(routePath)
