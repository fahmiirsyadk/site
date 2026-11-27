import { Option, Schema } from 'effect'
import { defineTaggedUnion } from 'foldkit/schema'

import { siteName, socialDirectory } from './config.ts'

export const Section = Schema.Literals(['thought', 'lab'])
export type Section = typeof Section.Type

export const allSections: ReadonlyArray<Section> = Section.literals

export const TocEntry = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  level: Schema.Int,
})
export type TocEntry = typeof TocEntry.Type

const postFields = {
  slug: Schema.String,
  title: Schema.String,
  section: Section,
  date: Schema.String,
  dateLabel: Schema.String,
  tags: Schema.Array(Schema.String),
  excerpt: Schema.OptionFromNullOr(Schema.String),
  banner: Schema.OptionFromNullOr(Schema.String),
  ogTitle: Schema.OptionFromNullOr(Schema.String),
  ogDescription: Schema.OptionFromNullOr(Schema.String),
  ogImage: Schema.OptionFromNullOr(Schema.String),
  toc: Schema.Array(TocEntry),
}

export const PostSummary = Schema.Struct(postFields)
export type PostSummary = typeof PostSummary.Type

export const Post = Schema.Struct({
  ...postFields,
  slices: Schema.Array(Schema.String),
})
export type Post = typeof Post.Type

export const socialCardPath = ({
  section,
  slug,
}: Pick<PostSummary, 'section' | 'slug'>): string =>
  `${socialDirectory}/${section}/${slug}.png`

export const socialCardAlt = ({ title }: Pick<PostSummary, 'title'>): string =>
  `${title} — ${siteName}`

const publishedAt = (post: PostSummary): number => Date.parse(post.date)

export const oldestFirst = (left: PostSummary, right: PostSummary): number =>
  publishedAt(left) - publishedAt(right)

export const newestFirst = (left: PostSummary, right: PostSummary): number =>
  oldestFirst(right, left)

export const firstPresent = (
  candidates: ReadonlyArray<Option.Option<string>>,
  fallback: string,
): string =>
  candidates
    .map(candidate => Option.getOrElse(candidate, () => ''))
    .find(value => value !== '') ?? fallback

export const CopyStatus = defineTaggedUnion({
  NotCopied: {},
  Copied: {},
})
export type CopyStatus = typeof CopyStatus.Type

export const CopyState = Schema.Struct({
  status: CopyStatus,
  revision: Schema.Int,
})
export type CopyState = typeof CopyState.Type

export const PostReveal = defineTaggedUnion({
  Complete: {},
  Revealing: { shown: Schema.Int },
})
export type PostReveal = typeof PostReveal.Type

export const visibleSlices = (
  reveal: PostReveal,
  slices: ReadonlyArray<string>,
): ReadonlyArray<string> =>
  PostReveal.match(reveal, {
    Complete: () => slices,
    Revealing: ({ shown }) => slices.slice(0, shown),
  })

export const isRevealPending = (
  reveal: PostReveal,
  slices: ReadonlyArray<string>,
): boolean =>
  PostReveal.match(reveal, {
    Complete: () => false,
    Revealing: ({ shown }) => shown < slices.length,
  })

export const revealNextSlice = (
  reveal: PostReveal,
  slices: ReadonlyArray<string>,
): PostReveal =>
  PostReveal.match<PostReveal>(reveal, {
    Complete: () => PostReveal.Complete(),
    Revealing: ({ shown }) =>
      shown + 1 < slices.length
        ? PostReveal.Revealing({ shown: shown + 1 })
        : PostReveal.Complete(),
  })
