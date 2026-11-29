import { document } from 'virtual:@effect/ui/document'

import { layerHttp } from '@effect/ui/html/HtmlServerHttp'

import { pageStatus, prerenderPaths } from './prerender.ts'
import { AppRoute } from './route.ts'

import { loadPost } from '#ffi/Content.ffi.ts'
import { app } from '#ps/Site.App'
import { notFoundPath } from '#ps/Site.Config'
import { publishedPosts } from '#ps/Site.Content'

await Promise.all(publishedPosts.map(post => loadPost(post.slug)))

export default layerHttp(app, {
  routes: AppRoute,
  document,
  status: pageStatus,
})

export const prerender: ReadonlyArray<string> = [
  ...prerenderPaths,
  notFoundPath,
]
