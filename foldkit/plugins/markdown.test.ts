import { describe, expect, test } from 'vitest'

import { renderMarkdown } from './markdown.ts'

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
