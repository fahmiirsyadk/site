import { document } from 'virtual:@effect/ui/document'

import { layerHttp } from '@effect/ui/html/HtmlServerHttp'

import { App } from './App.ts'
import { notFoundPath } from './config.ts'
import { loadPost, publishedPosts } from './content.ts'
import { pageStatus, prerenderPaths } from './prerender.ts'
import { AppRoute } from './route.ts'

// Server tidak menjalankan Command, jadi semua post dimuat ke cache dulu
// supaya view post merender isinya.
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
