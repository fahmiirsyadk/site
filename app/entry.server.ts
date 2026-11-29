import { document } from 'virtual:@effect/ui/document'

import { layerHttp } from '@effect/ui/html/HtmlServerHttp'

import { loadPost } from '#ffi/Content.ffi.ts'
import { app } from '#ps/Site.App'
import { notFoundPath } from '#ps/Site.Config'
import { publishedPosts } from '#ps/Site.Content'
import { pageStatus, prerenderPaths } from '#ps/Site.Prerender'
import { appRoutes } from '#ps/Site.Route'

await Promise.all(publishedPosts.map(post => loadPost(post.slug)))

export default layerHttp(app, {
  routes: appRoutes,
  document,
  status: pageStatus,
})

export const prerender: ReadonlyArray<string> = [
  ...prerenderPaths,
  notFoundPath,
]
