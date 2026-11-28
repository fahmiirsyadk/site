import { document } from 'virtual:@effect/ui/document'

import { layerHttp } from '@effect/ui/html/HtmlServerHttp'

import { App } from './App.ts'
import { notFoundPath } from './config.ts'
import { loadPost, publishedPosts } from './content.ts'
import { pageStatus, prerenderPaths } from './prerender.ts'
import { AppRoute } from './route.ts'

await Promise.all(publishedPosts.map(post => loadPost(post.slug)))

export default layerHttp(App, {
  routes: AppRoute,
  document,
  status: pageStatus,
})

export const prerender: ReadonlyArray<string> = [
  ...prerenderPaths,
  notFoundPath,
]
