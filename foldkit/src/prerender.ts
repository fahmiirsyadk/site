import { publishedPosts } from './content'
import { allSections } from './post'
import { AppRoute, routePath } from './route'

export const prerenderRoutes: ReadonlyArray<AppRoute> = [
  AppRoute.Home(),
  ...allSections.map(section => AppRoute.Section({ section })),
  ...publishedPosts.map(post =>
    AppRoute.Post({ section: post.section, slug: post.slug }),
  ),
]

export const prerenderPaths: ReadonlyArray<string> =
  prerenderRoutes.map(routePath)
