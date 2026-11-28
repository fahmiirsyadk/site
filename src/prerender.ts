import { Option } from 'effect'

import { findPost, publishedPosts } from './content'
import { AppRoute, routePath, siteRoutes } from './route'

export const prerenderRoutes: ReadonlyArray<AppRoute> =
  siteRoutes(publishedPosts)

export const prerenderPaths: ReadonlyArray<string> =
  prerenderRoutes.map(routePath)

// Status HTTP tiap route. Route Post dengan slug yang tidak terbit tetap
// cocok dengan pola `/:section/:slug`, jadi 404-nya ditentukan di sini.
export const pageStatus = (route: AppRoute): number =>
  AppRoute.match(route, {
    Home: () => 200,
    Section: () => 200,
    Post: ({ params }) =>
      Option.isSome(findPost(params.section, params.slug)) ? 200 : 404,
    NotFound: () => 404,
  })
