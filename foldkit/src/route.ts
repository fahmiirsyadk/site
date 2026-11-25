import { Schema, pipe } from 'effect'
import { Route } from 'foldkit'
import { defineRouteUnion } from 'foldkit/route'

import { Section } from './post'

export const AppRoute = defineRouteUnion({
  Home: {},
  Post: { section: Section, slug: Schema.String },
  NotFound: { path: Schema.String },
})

export type AppRoute = typeof AppRoute.Type

export const homeRouter = pipe(Route.root, Route.mapTo(AppRoute.Home))

export const postRouter = pipe(
  Route.schemaSegment('section', Section),
  Route.slash(Route.string('slug')),
  Route.mapTo(AppRoute.Post),
)

const routeParser = Route.oneOf(postRouter, homeRouter)

export const urlToAppRoute = Route.parseUrlWithFallback(
  routeParser,
  AppRoute.NotFound,
)

export const routePath = (route: AppRoute): string =>
  AppRoute.match(route, {
    Home: () => '/',
    Post: ({ section, slug }) => `/${section}/${slug}/`,
    NotFound: ({ path }) => path,
  })
