import hljs from 'highlight.js'
import MarkdownIt from 'markdown-it'
import footnote from 'markdown-it-footnote'

import {
  contentScrollId,
  pageViewId,
  seaCanvasId,
  seaFooterId,
} from '../src/config.ts'
import { type TocEntry } from '../src/post.ts'
import { sliceBlocks, topLevelBlocks } from './slices.ts'

type Tokens = ReturnType<InstanceType<typeof MarkdownIt>['parse']>

const NO_DITHER_SUFFIX = '#no-dither'

const mediaPath = (source: string): string =>
  source.split(/[?#]/, 1)[0]?.toLowerCase() ?? ''

const isMp4 = (source: string): boolean => mediaPath(source).endsWith('.mp4')
const isGif = (source: string): boolean => mediaPath(source).endsWith('.gif')

const markdown = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
  highlight: (code, language) => highlightBlock(code, language),
})
markdown.use(footnote)

const highlightBlock = (code: string, language: string): string => {
  const isKnown = language !== '' && hljs.getLanguage(language) !== undefined
  const body = isKnown
    ? hljs.highlight(code, { language, ignoreIllegals: true }).value
    : markdown.utils.escapeHtml(code)
  const className =
    language === ''
      ? 'hljs'
      : `hljs language-${markdown.utils.escapeHtml(language)}`
  return `<pre><code class="${className}">${body}</code></pre>`
}

const attribute = (name: string, value: string | null): string =>
  value === null ? '' : ` ${name}="${markdown.utils.escapeHtml(value)}"`

const plainImage = (
  source: string,
  alt: string,
  title: string | null,
): string =>
  `<img class="markdown-image-plain" src="${markdown.utils.escapeHtml(source)}" alt="${markdown.utils.escapeHtml(alt)}" loading="lazy"${attribute('title', title)}>`

const video = (source: string, alt: string, title: string | null): string =>
  `<video class="markdown-video-plain" src="${markdown.utils.escapeHtml(source)}" controls playsinline preload="metadata" aria-label="${markdown.utils.escapeHtml(alt)}"${attribute('title', title)}></video>`

const ditheredImage = (
  source: string,
  alt: string,
  title: string | null,
): string =>
  `<span class="dithered-image dithered-image-inline" data-dithered-image=""><img class="dithered-image-source" data-dithered-source="" src="${markdown.utils.escapeHtml(source)}" alt="${markdown.utils.escapeHtml(alt)}" loading="lazy"${attribute('title', title)}><canvas data-dithered-canvas="" aria-hidden="true"></canvas></span>`

const attributeText = (
  token: Tokens[number] | undefined,
  name: string,
): string | null => {
  const value = token?.attrGet(name)
  return value === null || value === undefined ? null : String(value)
}

const renderImage = (
  source: string,
  alt: string,
  title: string | null,
): string => {
  if (source.endsWith(NO_DITHER_SUFFIX)) {
    return plainImage(source.slice(0, -NO_DITHER_SUFFIX.length), alt, title)
  }
  if (isMp4(source)) {
    return video(source, alt, title)
  }
  if (isGif(source)) {
    return plainImage(source, alt, title)
  }
  return ditheredImage(source, alt, title)
}

markdown.renderer.rules.image = (tokens, index, options, environment) => {
  const token = tokens[index]
  const alt = markdown.renderer.renderInlineAsText(
    token?.children ?? [],
    options,
    environment,
  )
  return renderImage(
    attributeText(token, 'src') ?? '',
    alt,
    attributeText(token, 'title'),
  )
}

const HEADING_ID_LEVELS = new Set([2, 3, 4])

const PAGE_LANDMARK_IDS: ReadonlyArray<string> = [
  contentScrollId,
  pageViewId,
  seaFooterId,
  seaCanvasId,
]

const slugifyHeading = (label: string): string => {
  const slug = label
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
  return slug.length > 0 ? slug : 'heading'
}

const uniqueId = (
  base: string,
  used: ReadonlySet<string>,
  suffix = 1,
): string => {
  const candidate = suffix === 1 ? base : `${base}-${suffix}`
  return used.has(candidate) ? uniqueId(base, used, suffix + 1) : candidate
}

const headingLevel = (tag: string): number => Number(tag.slice(1))

const renderedHeadingTag = (level: number): string =>
  level <= 2 ? 'h2' : `h${Math.min(level, 6)}`

const labelOf = (tokens: Tokens, openIndex: number): string =>
  (tokens[openIndex + 1]?.children ?? [])
    .filter(child => child.type === 'text' || child.type === 'code_inline')
    .map(child => child.content)
    .join('')

const applyHeadings = (tokens: Tokens): Array<TocEntry> => {
  const used = new Set<string>(PAGE_LANDMARK_IDS)
  return tokens.flatMap((token, index) => {
    if (token.type !== 'heading_open') {
      return []
    }
    const level = headingLevel(token.tag)
    const tag = renderedHeadingTag(level)
    token.tag = tag
    const closing = tokens
      .slice(index + 1)
      .find(candidate => candidate.type === 'heading_close')
    if (closing !== undefined) {
      closing.tag = tag
    }
    if (!HEADING_ID_LEVELS.has(level)) {
      return []
    }
    const label = labelOf(tokens, index)
    const id = uniqueId(slugifyHeading(label), used)
    used.add(id)
    token.attrSet('id', id)
    token.attrSet('tabindex', '-1')
    return [{ id, label, level }]
  })
}

export const renderMarkdown = (
  source: string,
): Readonly<{ slices: Array<string>; toc: Array<TocEntry> }> => {
  const environment = {}
  const tokens = markdown.parse(source, environment)
  const toc = applyHeadings(tokens)
  const slices = sliceBlocks(topLevelBlocks(tokens)).map(blocks =>
    markdown.renderer.render(blocks.flat(), markdown.options, environment),
  )
  return { slices, toc }
}
