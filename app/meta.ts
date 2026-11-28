import { Option } from 'effect'

import { findPost } from './content'
import { AppRoute, canonicalForRoute } from './route'

import {
  type Meta,
  homeMeta,
  jsonLdOf,
  notFoundMeta,
  postMeta,
  sectionMeta,
} from '#ps/Site.Meta'

export const metaForRoute = (route: AppRoute): Meta =>
  AppRoute.match(route, {
    Home: () => homeMeta,
    Section: ({ params }) => sectionMeta(params.section),
    Post: ({ params }) =>
      Option.match(findPost(params.section, params.slug), {
        onNone: () => notFoundMeta,
        onSome: postMeta,
      }),
    NotFound: () => notFoundMeta,
  })

export const jsonLdValue = (route: AppRoute, meta: Meta): object =>
  jsonLdOf(canonicalForRoute(route), meta)
