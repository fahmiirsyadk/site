import { Option, Schema } from 'effect'
import { loadPostModule, postSummaries } from 'virtual:post-index'

import * as ContentPs from '../ps/output/Site.Content/index.js'
import { Post, PostSummary, type Section } from './post'

const summaries: ReadonlyArray<PostSummary> = Schema.decodeUnknownSync(
  Schema.Array(PostSummary),
)(postSummaries)

const loadedPosts = new Map<string, Post>()

// Urutan, pencarian, dan tetangga artikel ditulis di PureScript (ps/src/Site/Content.purs).
// Anotasi di bawah adalah kontraknya: tsc menolak bila tipe hasil generator
// (ps/output/*/index.d.ts) tidak cocok dengan API yang dipakai modul lain.
export const publishedPosts: ReadonlyArray<PostSummary> =
  ContentPs.publishedOf(summaries)

export const postsInSection = (section: Section): ReadonlyArray<PostSummary> =>
  ContentPs.postsInSection(publishedPosts, section)

export const findPost = (
  section: Section,
  slug: string,
): Option.Option<PostSummary> =>
  ContentPs.findPost(publishedPosts, section, slug)

export const neighboringPosts = (
  post: PostSummary,
): Readonly<{
  older: Option.Option<PostSummary>
  newer: Option.Option<PostSummary>
}> => ContentPs.neighboringPosts(publishedPosts, post)

export const findLoadedPost = (slug: string): Option.Option<Post> =>
  Option.fromUndefinedOr(loadedPosts.get(slug))

export const registerLoadedPost = (post: Post): void => {
  loadedPosts.set(post.slug, post)
}

export const prefetchPosts = (): void => {
  publishedPosts.forEach(post => {
    loadPost(post.slug).catch(() => undefined)
  })
}

export const loadPost = async (slug: string): Promise<void> => {
  if (loadedPosts.has(slug)) {
    return
  }
  const loader = loadPostModule[slug]
  if (loader === undefined) {
    throw new Error(`no published post with slug "${slug}"`)
  }
  const module = await loader()
  loadedPosts.set(slug, Schema.decodeUnknownSync(Post)(module.post))
}
