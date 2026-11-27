import { describe, expect, test } from 'vitest'

import { renderMarkdown as renderSlices } from './markdown.ts'

const renderMarkdown = (source: string) => {
  const { slices, toc } = renderSlices(source)
  return { html: slices.join(''), toc }
}

describe('renderMarkdown', () => {
  test('gives a heading named after a page landmark an id the page does not already use', () => {
    const { html, toc } = renderMarkdown(
      '## Sea footer\n\n## Page view\n\n## Sea canvas\n\n## Content scroll',
    )

    expect(toc.map(entry => entry.id)).toEqual([
      'sea-footer-2',
      'page-view-2',
      'sea-canvas-2',
      'content-scroll-2',
    ])
    expect(html).not.toMatch(
      /id="(sea-footer|page-view|sea-canvas|content-scroll)"/u,
    )
  })

  test('wraps a dithered image in the cover markup the prose views use', () => {
    const { html } = renderMarkdown('![power](/assets/images/power.webp)')

    expect(html).toContain(
      '<span class="dithered-image dithered-image-inline" data-dithered-image="">',
    )
    expect(html).toContain(
      '<img class="dithered-image-source" data-dithered-source="" src="/assets/images/power.webp"',
    )
    expect(html).toContain(
      '<canvas data-dithered-canvas="" aria-hidden="true"></canvas>',
    )
  })

  test('honours the #no-dither suffix by stripping it and rendering a plain image', () => {
    const { html } = renderMarkdown(
      '![chart](/assets/images/chart.webp#no-dither)',
    )

    expect(html).toContain(
      '<img class="markdown-image-plain" src="/assets/images/chart.webp" alt="chart"',
    )
    expect(html).not.toContain('dithered-image')
  })

  test('renders mp4 sources as video and gif sources as plain images', () => {
    const { html } = renderMarkdown(
      '![clip](/assets/clip.mp4?v=2)\n\n![loop](/assets/loop.gif)',
    )

    expect(html).toContain(
      '<video class="markdown-video-plain" src="/assets/clip.mp4?v=2" controls',
    )
    expect(html).toContain(
      '<img class="markdown-image-plain" src="/assets/loop.gif" alt="loop"',
    )
  })

  test('lists the level 2 to 4 headings in the table of contents under the ids they render', () => {
    const { toc } = renderMarkdown(
      '# Top\n\n## Intro *now*\n\n##### Deep\n\n#### Detail',
    )

    expect(toc).toEqual([
      { id: 'intro-now', label: 'Intro now', level: 2 },
      { id: 'detail', label: 'Detail', level: 4 },
    ])
  })

  test('gives level 2 to 4 headings unique ids and renders level 1 as level 2 without one', () => {
    const { html } = renderMarkdown(
      '# Top\n\n## Same name\n\n### Same name\n\n#### Same name',
    )

    expect(html).toContain('<h2>Top</h2>')
    expect(html).toContain('<h2 id="same-name" tabindex="-1">')
    expect(html).toContain('<h3 id="same-name-2" tabindex="-1">')
    expect(html).toContain('<h4 id="same-name-3" tabindex="-1">')
  })

  test('derives heading ids from the rendered label, not the markdown source', () => {
    const { html } = renderMarkdown(
      '## [Read *this*](https://example.com) first',
    )

    expect(html).toContain('<h2 id="read-this-first" tabindex="-1">')
  })

  test('highlights fenced code of a known language and escapes unknown ones', () => {
    const { html } = renderMarkdown(
      '```typescript\nconst x = "<b>"\n```\n\n```text\n<i>\n```',
    )

    expect(html).toContain(
      '<pre><code class="hljs language-typescript"><span class="hljs-keyword">const</span>',
    )
    expect(html).toContain('<pre><code class="hljs language-text">&lt;i&gt;')
  })
})

const paragraphs = (count: number): string =>
  Array.from({ length: count }, (_, index) => `Block ${index + 1}.`).join(
    '\n\n',
  )

const sliceTexts = (slices: ReadonlyArray<string>): ReadonlyArray<string> =>
  slices.map(slice =>
    [...slice.matchAll(/Block (\d+)\./gu)].map(match => match[1]).join(','),
  )

describe('post slices', () => {
  test('hold every block exactly once and in order, four in the opening slice and six in each after', () => {
    const { slices } = renderSlices(paragraphs(17))

    expect(sliceTexts(slices)).toEqual([
      '1,2,3,4',
      '5,6,7,8,9,10',
      '11,12,13,14,15,16',
      '17',
    ])
  })

  test('keep a post of four blocks or fewer in one slice, and an empty post in none', () => {
    expect(renderSlices(paragraphs(4)).slices).toHaveLength(1)
    expect(renderSlices(paragraphs(1)).slices).toHaveLength(1)
    expect(renderSlices(paragraphs(5)).slices).toHaveLength(2)
    expect(renderSlices('').slices).toEqual([])
  })

  test('count a list, a fenced block and the footnote section as one block each', () => {
    const { slices } = renderSlices(
      [
        'One.[^a] and[^b]',
        '- item\n- item\n\n  more',
        '```ts\nconst a = 1\n\nconst b = 2\n```',
        '> quote\n>\n> again',
        'Five.',
        '[^a]: Note text.\n\n[^b]: Second note.\n\n    Continued.',
      ].join('\n\n'),
    )

    expect(slices).toHaveLength(2)
    expect(slices[0]).toContain('<ul>')
    expect(slices[0]).toContain('</code></pre>')
    expect(slices[0]).toContain('footnote-ref')
    expect(slices[1]).toContain('Five.')
    expect(slices[1]).toContain('footnotes')
    expect(slices[1]).toContain('Note text.')
    expect(slices[1]).toContain('Second note.')
    expect(slices[1]).toContain('Continued.')
    expect(slices[1]?.trimEnd().endsWith('</section>')).toBe(true)
    expect(slices[0]).not.toContain('<section')
  })

  test('keep heading ids and the table of contents as the whole body would give them', () => {
    const { slices, toc } = renderSlices(
      [
        ...Array.from({ length: 5 }, () => 'Filler.'),
        '## Late heading',
        '## Late heading',
      ].join('\n\n'),
    )

    expect(toc.map(entry => entry.id)).toEqual([
      'late-heading',
      'late-heading-2',
    ])
    expect(slices[1]).toContain('<h2 id="late-heading" tabindex="-1">')
    expect(slices[1]).toContain('<h2 id="late-heading-2" tabindex="-1">')
  })
})
