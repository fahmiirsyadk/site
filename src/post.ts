import { Option, Schema } from 'effect'
import { defineTaggedUnion } from 'foldkit/schema'

import * as PostPs from '../ps/output/Site.Post/index.js'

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

// Implementasinya ditulis di PureScript (ps/src/Site/Post.purs). Anotasi di bawah
// adalah kontraknya: tsc menolak bila tipe hasil generator (ps/output/*/index.d.ts)
// tidak cocok dengan API yang dipakai modul lain.
export const socialCardPath: (
  post: Pick<PostSummary, 'section' | 'slug'>,
) => string = PostPs.socialCardPath

export const socialCardAlt: (post: Pick<PostSummary, 'title'>) => string =
  PostPs.socialCardAlt

export const oldestFirst: (left: PostSummary, right: PostSummary) => number =
  PostPs.oldestFirst

export const newestFirst: (left: PostSummary, right: PostSummary) => number =
  PostPs.newestFirst

export const firstPresent: (
  candidates: ReadonlyArray<Option.Option<string>>,
  fallback: string,
) => string = PostPs.firstPresent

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

export const visibleSlices: (
  reveal: PostReveal,
  slices: ReadonlyArray<string>,
) => ReadonlyArray<string> = PostPs.visibleSlices

export const isRevealPending: (
  reveal: PostReveal,
  slices: ReadonlyArray<string>,
) => boolean = PostPs.isRevealPending

export const revealNextSlice: (
  reveal: PostReveal,
  slices: ReadonlyArray<string>,
) => PostReveal = PostPs.revealNextSlice
