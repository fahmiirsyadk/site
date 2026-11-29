import { Option, Schema } from 'effect'

import {
  decodeFrontmatter,
  decodeSlug,
  splitFrontmatter,
} from './frontmatter.ts'
import { htmlToSlice } from './htmlTree.ts'
import { renderMarkdown } from './markdown.ts'

import { type Post } from '#ps/Site.Ffi.Post'
import { postSchema, summarySchema } from '#ps/Site.Post'
import { dateLabel, slugFromPath } from '#ps/Site.PostSource'

export type CompiledPost = Readonly<{
  path: string
  status: 'published' | 'draft'
  post: Post
}>

export const compilePost = (path: string, source: string): CompiledPost => {
  const split = splitFrontmatter(path, source)
  const frontmatter = decodeFrontmatter(path, split.frontmatter)
  const rendered = renderMarkdown(split.body)
  const post: Post = {
    slug: decodeSlug(path, frontmatter.slug ?? slugFromPath(path)),
    title: frontmatter.title,
    section: frontmatter.section,
    date: frontmatter.date,
    dateLabel: dateLabel(frontmatter.date),
    tags: frontmatter.tags ?? [],
    excerpt: Option.fromUndefinedOr(frontmatter.excerpt),
    banner: Option.fromUndefinedOr(frontmatter.banner),
    ogTitle: Option.fromUndefinedOr(frontmatter.ogTitle),
    ogDescription: Option.fromUndefinedOr(frontmatter.ogDescription),
    ogImage: Option.fromUndefinedOr(frontmatter.ogImage),
    toc: rendered.toc,
    slices: rendered.slices.map(htmlToSlice),
  }
  return { path, status: frontmatter.status, post }
}

export const postModuleSource = (post: Post): string =>
  `export const post = ${JSON.stringify(Schema.encodeSync(postSchema)(post))}\n`

export const summaryJson = (post: Post): unknown =>
  Schema.encodeSync(summarySchema)(post)
