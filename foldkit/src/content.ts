import { Array, Option, Schema } from 'effect'
import { loadPostModule, postSummaries } from 'virtual:post-index'

import { Post, PostSummary, type Section } from './post'

const summaries: ReadonlyArray<PostSummary> = Schema.decodeUnknownSync(
  Schema.Array(PostSummary),
)(postSummaries)

const loadedPosts = new Map<string, Post>()

const publishedAt = (summary: PostSummary): number => Date.parse(summary.date)

const oldestFirst = (left: PostSummary, right: PostSummary): number =>
  publishedAt(left) - publishedAt(right)

export const publishedPosts: ReadonlyArray<PostSummary> = [...summaries].sort(
  (left, right) => oldestFirst(right, left),
)

export const postsInSection = (section: Section): ReadonlyArray<PostSummary> =>
  publishedPosts.filter(summary => summary.section === section)

export const findPost = (
  section: Section,
  slug: string,
): Option.Option<PostSummary> =>
  Array.findFirst(
    publishedPosts,
    summary => summary.section === section && summary.slug === slug,
  )

export const neighboringPosts = (
  post: PostSummary,
): Readonly<{
  older: Option.Option<PostSummary>
  newer: Option.Option<PostSummary>
}> => {
  const siblings = [
    ...publishedPosts.filter(summary => summary.section === post.section),
  ].sort(oldestFirst)
  const index = Array.findFirstIndex(
    siblings,
    summary => summary.slug === post.slug,
  )
  return {
    older: Option.flatMap(index, position => Array.get(siblings, position - 1)),
    newer: Option.flatMap(index, position => Array.get(siblings, position + 1)),
  }
}

export const findLoadedPost = (slug: string): Option.Option<Post> =>
  Option.fromUndefinedOr(loadedPosts.get(slug))

export const registerLoadedPost = (post: Post): void => {
  loadedPosts.set(post.slug, post)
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
