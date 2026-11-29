import { type Schema } from 'effect'

import { Command, type Component, Router, type Subscription } from '@effect/ui'

import { AppRoute, postRoute as appPostRoute } from '#app/route.ts'
import { type Section } from '#ps/Site.Ffi.Post'

export { homeRoute, routePath, sectionRoute } from '#app/route.ts'

type RouteCase =
  | { readonly _tag: 'Home' }
  | { readonly _tag: 'Section'; readonly section: Section }
  | { readonly _tag: 'Post'; readonly section: Section; readonly slug: string }
  | { readonly _tag: 'NotFound'; readonly rest: string }

export const routeSchema: Schema.Codec<AppRoute, unknown> = AppRoute

export const postRoute =
  (section: Section) =>
  (slug: string): AppRoute =>
    appPostRoute(section, slug)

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
