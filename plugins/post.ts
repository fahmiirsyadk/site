import { Option, Schema } from 'effect'

import { Post, PostSummary } from '../src/post.ts'
import {
  decodeFrontmatter,
  decodeSlug,
  splitFrontmatter,
} from './frontmatter.ts'
import { htmlToSlice } from './htmlTree.ts'
import { renderMarkdown } from './markdown.ts'

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

export type CompiledPost = Readonly<{
  path: string
  status: 'published' | 'draft'
  post: Post
}>

const dateLabelOf = (date: string): string => {
  const [year, month, day] = date.slice(0, 10).split('-')
  return `${MONTH_NAMES[Number(month) - 1]} ${Number(day)}, ${year}`
}

const slugFromPath = (path: string): string =>
  (path.split(/[\\/]/).at(-1) ?? '').replace(/\.md$/, '')

export const compilePost = (path: string, source: string): CompiledPost => {
  const split = splitFrontmatter(path, source)
  const frontmatter = decodeFrontmatter(path, split.frontmatter)
  const rendered = renderMarkdown(split.body)
  const post: Post = {
    slug: decodeSlug(path, frontmatter.slug ?? slugFromPath(path)),
    title: frontmatter.title,
    section: frontmatter.section,
    date: frontmatter.date,
    dateLabel: dateLabelOf(frontmatter.date),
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
  `export const post = ${JSON.stringify(Schema.encodeSync(Post)(post))}\n`

export const summaryJson = (post: Post): unknown =>
  Schema.encodeSync(PostSummary)(post)
