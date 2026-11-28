import { Schema } from 'effect'

import { Route } from '@effect/ui'

import { siteUrl } from './config.ts'
import { type PostSummary, Section, allSections } from './post.ts'

export const AppRoute = Route.union({
  Home: Route.make('/'),
  Section: Route.make('/:section', { params: { section: Section } }),
  Post: Route.make('/:section/:slug', {
    params: { section: Section, slug: Schema.String },
  }),
  NotFound: Route.make('/*'),
})

export type AppRoute = typeof AppRoute.Type

export const homeRoute: AppRoute = AppRoute.Home()

export const sectionRoute = (section: Section): AppRoute =>
  AppRoute.Section({ params: { section } })

export const postRoute = (section: Section, slug: string): AppRoute =>
  AppRoute.Post({ params: { section, slug } })

export const routePath = (route: AppRoute): string => AppRoute.print(route)

export const canonicalForRoute = (route: AppRoute): string =>
  `${siteUrl}${routePath(route)}`

export const notFoundPathOf = (route: AppRoute): string =>
  AppRoute.match(route, {
    Home: () => '/',
    Section: routePath,
    Post: routePath,
    NotFound: ({ params }) => `/${params['*']}`,
  })

export const siteRoutes = (
  posts: ReadonlyArray<PostSummary>,
): ReadonlyArray<AppRoute> => [
  homeRoute,
  ...allSections.map(sectionRoute),
  ...posts.map(post => postRoute(post.section, post.slug)),
]
