import { Schema } from 'effect'
import { parse } from 'yaml'

import { Section } from '../src/post.ts'

const Slug = Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))

const IsoDateTime = Schema.String.check(
  Schema.isPattern(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/,
  ),
)

export const Frontmatter = Schema.Struct({
  title: Schema.String.check(Schema.isNonEmpty()),
  date: IsoDateTime,
  slug: Schema.optionalKey(Slug),
  section: Section,
  status: Schema.Literals(['published', 'draft']),
  tags: Schema.optionalKey(Schema.Array(Schema.String)),
  excerpt: Schema.optionalKey(Schema.String),
  banner: Schema.optionalKey(Schema.String),
  ogTitle: Schema.optionalKey(Schema.String),
  ogDescription: Schema.optionalKey(Schema.String),
  ogImage: Schema.optionalKey(Schema.String),
})
export type Frontmatter = typeof Frontmatter.Type

export type SplitSource = Readonly<{
  frontmatter: unknown
  body: string
}>

const FRONTMATTER_PATTERN =
  /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/

const parseYaml = (path: string, text: string): unknown => {
  try {
    return parse(text)
  } catch (cause) {
    throw new Error(
      `${path}: frontmatter is not valid YAML: ${String(cause)}`,
      { cause },
    )
  }
}

export const splitFrontmatter = (path: string, source: string): SplitSource => {
  const match = FRONTMATTER_PATTERN.exec(source)
  if (match === null) {
    throw new Error(`${path}: frontmatter must start with --- and end with ---`)
  }
  return {
    frontmatter: parseYaml(path, match[1] ?? ''),
    body: match[2] ?? '',
  }
}

export const decodeFrontmatter = (path: string, data: unknown): Frontmatter => {
  try {
    return Schema.decodeUnknownSync(Frontmatter)(data)
  } catch (cause) {
    throw new Error(`${path}: invalid frontmatter: ${String(cause)}`, { cause })
  }
}

export const decodeSlug = (path: string, slug: string): string => {
  try {
    return Schema.decodeSync(Slug)(slug)
  } catch (cause) {
    throw new Error(`${path}: invalid slug "${slug}"`, { cause })
  }
}
