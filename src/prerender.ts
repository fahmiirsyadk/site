import { Option } from 'effect'

import { findPost, publishedPosts } from './content'
import { AppRoute, routePath, siteRoutes } from './route'

export const prerenderRoutes: ReadonlyArray<AppRoute> =
  siteRoutes(publishedPosts)

export const prerenderPaths: ReadonlyArray<string> =
  prerenderRoutes.map(routePath)

export const pageStatus = (route: AppRoute): number =>
  AppRoute.match(route, {
    Home: () => 200,
    Section: () => 200,
    Post: ({ params }) =>
      Option.isSome(findPost(params.section, params.slug)) ? 200 : 404,
    NotFound: () => 404,
  })
