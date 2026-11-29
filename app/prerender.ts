import { Option } from 'effect'

import { AppRoute, routePath } from './route'

import { findPost, publishedPosts } from '#ps/Site.Content'
import { siteRoutes } from '#ps/Site.Route'

export const prerenderRoutes: ReadonlyArray<AppRoute> =
  siteRoutes(publishedPosts)

export const prerenderPaths: ReadonlyArray<string> =
  prerenderRoutes.map(routePath)

export const pageStatus = (route: AppRoute): number =>
  AppRoute.match(route, {
    Home: () => 200,
    Section: () => 200,
    Post: ({ params }) =>
      Option.isSome(findPost(params.section)(params.slug)) ? 200 : 404,
    NotFound: () => 404,
  })
