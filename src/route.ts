import { Schema, pipe } from 'effect'
import { Route } from 'foldkit'
import { defineRouteUnion } from 'foldkit/route'

import { siteUrl } from './config.ts'
import { type PostSummary, Section, allSections } from './post.ts'

export const AppRoute = defineRouteUnion({
  Home: {},
  Section: { section: Section },
  Post: { section: Section, slug: Schema.String },
  NotFound: { path: Schema.String },
})

export type AppRoute = typeof AppRoute.Type

export const homeRouter = pipe(Route.root, Route.mapTo(AppRoute.Home))

export const sectionRouter = pipe(
  Route.schemaSegment('section', Section),
  Route.mapTo(AppRoute.Section),
)

export const postRouter = pipe(
  Route.schemaSegment('section', Section),
  Route.slash(Route.string('slug')),
  Route.mapTo(AppRoute.Post),
)

const routeParser = Route.oneOf(postRouter, sectionRouter, homeRouter)

const normalizedPath = (path: string): string =>
  `/${path
    .split('/')
    .filter(segment => segment !== '')
    .join('/')}`

export const urlToAppRoute = Route.parseUrlWithFallback(routeParser, {
  make: ({ path }) => AppRoute.NotFound({ path: normalizedPath(path) }),
})

export const routePath = (route: AppRoute): string =>
  AppRoute.match(route, {
    Home: () => '/',
    Section: ({ section }) => `/${section}/`,
    Post: ({ section, slug }) => `/${section}/${slug}/`,
    NotFound: ({ path }) => path,
  })

export const canonicalForRoute = (route: AppRoute): string =>
  `${siteUrl}${routePath(route)}`

export const siteRoutes = (
  posts: ReadonlyArray<PostSummary>,
): ReadonlyArray<AppRoute> => [
  AppRoute.Home(),
  ...allSections.map(section => AppRoute.Section({ section })),
  ...posts.map(post =>
    AppRoute.Post({ section: post.section, slug: post.slug }),
  ),
]
