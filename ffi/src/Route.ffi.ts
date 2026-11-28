import { type Section } from '#app/post.ts'
import {
  AppRoute,
  postRoute as appPostRoute,
  homeRoute as appHomeRoute,
  routePath as appRoutePath,
  sectionRoute as appSectionRoute,
} from '#app/route.ts'

export const homeRoute: AppRoute = appHomeRoute

export const sectionRoute = (section: Section): AppRoute =>
  appSectionRoute(section)

export const postRoute =
  (section: Section) =>
  (slug: string): AppRoute =>
    appPostRoute(section, slug)

export const routePath = (route: AppRoute): string => appRoutePath(route)

export const activeSectionImpl = (route: AppRoute): Section | null =>
  AppRoute.match(route, {
    Home: () => null,
    Section: ({ params }) => params.section,
    Post: ({ params }) => params.section,
    NotFound: () => null,
  })
