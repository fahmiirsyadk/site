import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

import { feedXml, robotsTxt, sitemapXml } from '../ps/output/Site.Feed/index.js'
import { feedPath, sitemapPath } from '../src/config.ts'
import type { Post } from '../src/post.ts'
import {
  type CompiledPost,
  compilePost,
  postModuleSource,
  summaryJson,
} from './post.ts'

const INDEX_ID = 'virtual:post-index'
const POST_PREFIX = 'virtual:post/'
const RESOLVED_PREFIX = '\0'

export const compileDirectory = (
  directory: string,
  watch: (file: string) => void,
): ReadonlyArray<CompiledPost> =>
  readdirSync(directory)
    .filter(name => name.endsWith('.md'))
    .sort()
    .map(name => {
      const file = join(directory, name)
      watch(file)
      return compilePost(file, readFileSync(file, 'utf8'))
    })

export const siteContent = ({
  directory,
}: Readonly<{ directory: string }>): Plugin => {
  const publishedPosts = (watch: (file: string) => void): ReadonlyArray<Post> =>
    compileDirectory(directory, watch)
      .filter(entry => entry.status === 'published')
      .map(entry => entry.post)

  const indexSource = (published: ReadonlyArray<Post>): string =>
    [
      `export const postSummaries = ${JSON.stringify(published.map(summaryJson))}`,
      'export const loadPostModule = {',
      ...published.map(
        post =>
          `  ${JSON.stringify(post.slug)}: () => import(${JSON.stringify(POST_PREFIX + post.slug)}),`,
      ),
      '}',
      '',
    ].join('\n')

  return {
    name: 'site-content',
    resolveId(id) {
      if (id === INDEX_ID || id.startsWith(POST_PREFIX)) {
        return RESOLVED_PREFIX + id
      }
      return null
    },
    load(id) {
      if (id === RESOLVED_PREFIX + INDEX_ID) {
        return indexSource(publishedPosts(file => this.addWatchFile(file)))
      }
      if (id.startsWith(RESOLVED_PREFIX + POST_PREFIX)) {
        const slug = id.slice((RESOLVED_PREFIX + POST_PREFIX).length)
        const entry = compileDirectory(directory, file =>
          this.addWatchFile(file),
        ).find(
          candidate =>
            candidate.status === 'published' && candidate.post.slug === slug,
        )
        if (entry === undefined) {
          return this.error(`no published post with slug "${slug}"`)
        }
        return postModuleSource(entry.post)
      }
      return null
    },
    generateBundle() {
      if (this.environment.name !== 'client') {
        return
      }
      const posts = publishedPosts(file => this.addWatchFile(file))
      const files = {
        [feedPath]: feedXml(posts),
        [sitemapPath]: sitemapXml(posts),
        '/robots.txt': robotsTxt,
      }
      Object.entries(files).forEach(([path, source]) => {
        this.emitFile({ type: 'asset', fileName: path.slice(1), source })
      })
    },
  }
}
