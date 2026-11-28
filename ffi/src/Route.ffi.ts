import { type Schema } from 'effect'

import { Command, type Component, Router, type Subscription } from '@effect/ui'

import { type Section } from '#app/post.ts'
import {
  AppRoute,
  postRoute as appPostRoute,
  homeRoute as appHomeRoute,
  routePath as appRoutePath,
  sectionRoute as appSectionRoute,
} from '#app/route.ts'

type RouteCase =
  | { readonly _tag: 'Home' }
  | { readonly _tag: 'Section'; readonly section: Section }
  | { readonly _tag: 'Post'; readonly section: Section; readonly slug: string }
  | { readonly _tag: 'NotFound'; readonly rest: string }

export const routeSchema: Schema.Codec<AppRoute, unknown> = AppRoute

export const homeRoute: AppRoute = appHomeRoute

export const sectionRoute = (section: Section): AppRoute =>
  appSectionRoute(section)

export const postRoute =
  (section: Section) =>
  (slug: string): AppRoute =>
    appPostRoute(section, slug)

export const routePath = (route: AppRoute): string => appRoutePath(route)

export const routeCase = (route: AppRoute): RouteCase =>
  AppRoute.match(route, {
    Home: (): RouteCase => ({ _tag: 'Home' }),
    Section: ({ params }): RouteCase => ({
      _tag: 'Section',
      section: params.section,
    }),
    Post: ({ params }): RouteCase => ({
      _tag: 'Post',
      section: params.section,
      slug: params.slug,
    }),
    NotFound: ({ params }): RouteCase => ({
      _tag: 'NotFound',
      rest: params['*'],
    }),
  })

export const pushRoute = <M>(
  route: AppRoute,
): Command.Command<M | Component.Noop, Router.Push | Router.Router> =>
  Router.push(AppRoute, route).pipe(Command.asNoop)

export const routeSubscription =
  (held: AppRoute) =>
  <M>(
    changed: (route: AppRoute) => M,
  ): Subscription.Subscription<M, Router.Push | Router.Router> =>
    Router.subscription(AppRoute, held, changed)
