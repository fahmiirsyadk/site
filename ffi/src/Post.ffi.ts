import { type Schema } from 'effect'

import { PostSummary } from '#app/post.ts'

export { allSections } from '#app/post.ts'

export { siteName, socialDirectory } from '#app/config.ts'

export const summarySchema: Schema.Codec<PostSummary, unknown> = PostSummary

export const parseDate = (value: string): number => Date.parse(value)

export const sortedCopy = <A>(
  compare: (left: A, right: A) => number,
  items: ReadonlyArray<A>,
): ReadonlyArray<A> => [...items].sort(compare)
