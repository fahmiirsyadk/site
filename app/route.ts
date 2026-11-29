import { Schema } from 'effect'

import { Route } from '@effect/ui'

import { type Section } from '#ps/Site.Ffi.Post'
import { sectionSchema } from '#ps/Site.Post'

export const AppRoute = Route.union({
  Home: Route.make('/'),
  Section: Route.make('/:section', { params: { section: sectionSchema } }),
  Post: Route.make('/:section/:slug', {
    params: { section: sectionSchema, slug: Schema.String },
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
