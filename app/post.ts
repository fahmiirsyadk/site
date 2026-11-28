import { Schema } from 'effect'

import { BodySlice } from './postBody.ts'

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
  slices: Schema.Array(BodySlice),
})
export type Post = typeof Post.Type
