import { type Option } from 'effect'

import {
  findLoadedPost as appFindLoadedPost,
  findPost as appFindPost,
  loadPost as appLoadPost,
  neighboringPosts as appNeighboringPosts,
  postsInSection as appPostsInSection,
} from '#app/content.ts'
import { type Post, type PostSummary, type Section } from '#app/post.ts'

export { publishedPosts } from '#app/content.ts'

export const postsInSection = (section: Section): ReadonlyArray<PostSummary> =>
  appPostsInSection(section)

export const findPost =
  (section: Section) =>
  (slug: string): Option.Option<PostSummary> =>
    appFindPost(section, slug)

export const neighboringPosts = (
  post: PostSummary,
): Readonly<{
  older: Option.Option<PostSummary>
  newer: Option.Option<PostSummary>
}> => appNeighboringPosts(post)

export const findLoadedPost = (slug: string): Option.Option<Post> =>
  appFindLoadedPost(slug)

export const loadPostPromise = (slug: string) => (): Promise<void> =>
  appLoadPost(slug)
