import { Schema } from 'effect'

export const Section = Schema.Literals(['thought', 'lab'])
export type Section = typeof Section.Type

export const allSections: ReadonlyArray<Section> = Section.literals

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
}

export const PostSummary = Schema.Struct(postFields)
export type PostSummary = typeof PostSummary.Type

export const Post = Schema.Struct({
  ...postFields,
  html: Schema.String,
})
export type Post = typeof Post.Type
