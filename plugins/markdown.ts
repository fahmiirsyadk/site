import hljs from 'highlight.js'
import MarkdownIt from 'markdown-it'
import footnote from 'markdown-it-footnote'

import {
  headingIdLevel,
  headingIds,
  renderImage,
  renderedHeadingTag,
  sliceBlocks,
  topLevelBlocks,
} from '../ps/output/Site.Markdown/index.js'
import { type TocEntry } from '../src/post.ts'

type Tokens = ReturnType<InstanceType<typeof MarkdownIt>['parse']>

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

const attributeText = (
  token: Tokens[number] | undefined,
  name: string,
): string | null => {
  const value = token?.attrGet(name)
  return value === null || value === undefined ? null : String(value)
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

const headingLevel = (tag: string): number => Number(tag.slice(1))

const labelOf = (tokens: Tokens, openIndex: number): string =>
  (tokens[openIndex + 1]?.children ?? [])
    .filter(child => child.type === 'text' || child.type === 'code_inline')
    .map(child => child.content)
    .join('')

const applyHeadings = (tokens: Tokens): Array<TocEntry> => {
  const headings = tokens.flatMap((token, index) => {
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
    return headingIdLevel(level)
      ? [{ token, label: labelOf(tokens, index), level }]
      : []
  })
  const ids = headingIds(headings.map(({ label }) => label))
  return headings.map(({ token, label, level }, index) => {
    const id = ids[index] ?? ''
    token.attrSet('id', id)
    token.attrSet('tabindex', '-1')
    return { id, label, level }
  })
}

export const renderMarkdown = (
  source: string,
): Readonly<{ slices: Array<string>; toc: Array<TocEntry> }> => {
  const environment = {}
  const tokens = markdown.parse(source, environment)
  const toc = applyHeadings(tokens)
  const slices = sliceBlocks(
    topLevelBlocks(token => token.nesting, tokens),
  ).map(blocks =>
    markdown.renderer.render(blocks.flat(), markdown.options, environment),
  )
  return { slices, toc }
}
