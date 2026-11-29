import { Option, Schema } from 'effect'
import {
  loadPostModule,
  postSummaries as indexedSummaries,
} from 'virtual:post-index'

import { Post, PostSummary } from '#app/post.ts'

export const postSummaries: ReadonlyArray<PostSummary> =
  Schema.decodeUnknownSync(Schema.Array(PostSummary))(indexedSummaries)

const loadedPosts = new Map<string, Post>()

export const findLoadedPost = (slug: string): Option.Option<Post> =>
  Option.fromUndefinedOr(loadedPosts.get(slug))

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

export const loadPostPromise = (slug: string) => (): Promise<void> =>
  loadPost(slug)

export const prefetchPosts = (posts: ReadonlyArray<PostSummary>): void => {
  posts.forEach(post => {
    loadPost(post.slug).catch(() => undefined)
  })
}
