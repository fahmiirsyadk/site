import { Option } from 'effect'
import { describe, expect, test } from 'vitest'

import { feedXml, robotsTxt, sitemapXml } from '#ps/Site.Feed'
import { type Summary as PostSummary } from '#ps/Site.Ffi.Post'

const post = (fields: Partial<PostSummary>): PostSummary => ({
  slug: 'a-post',
  title: 'A post',
  section: 'lab',
  date: '2026-08-25T18:00:00+07:00',
  dateLabel: 'Aug 25, 2026',
  tags: [],
  excerpt: Option.none(),
  banner: Option.none(),
  ogTitle: Option.none(),
  ogDescription: Option.none(),
  ogImage: Option.none(),
  toc: [],
  ...fields,
})

const parse = (xml: string): Document =>
  new DOMParser().parseFromString(xml, 'text/xml')

const textsOf = (xml: string, selector: string): ReadonlyArray<string> =>
  [...parse(xml).querySelectorAll(selector)].map(
    element => element.textContent ?? '',
  )

describe('feed', () => {
  test('lists the newest post first, whatever order it is given', () => {
    const older = post({ title: 'Older', date: '2026-08-25T23:30:00+07:00' })
    const newer = post({ title: 'Newer', date: '2026-08-25T17:00:00Z' })

    expect(textsOf(feedXml([older, newer]), 'item > title')).toEqual([
      'Newer',
      'Older',
    ])
  })

  test('identifies a post by its canonical address', () => {
    const xml = feedXml([post({})])

    expect(xml).toContain(
      '<guid isPermaLink="true">https://faah.me/lab/a-post</guid>',
    )
    expect(xml).toContain('<link>https://faah.me/lab/a-post</link>')
  })

  test('dates a post in the RFC 822 form at the instant it was published', () => {
    expect(feedXml([post({})])).toContain(
      '<pubDate>Tue, 25 Aug 2026 11:00:00 GMT</pubDate>',
    )
  })

  test('refuses a post whose date cannot be read', () => {
    expect(() => feedXml([post({ date: 'yesterday' })])).toThrow('yesterday')
  })

  test('keeps markup in a title as text', () => {
    expect(feedXml([post({ title: '</title><b> & "x"' })])).toContain(
      '<title>&lt;/title&gt;&lt;b&gt; &amp; &quot;x&quot;</title>',
    )
  })

  test('describes a post by its excerpt, else its social text, else its title', () => {
    const description = (fields: Partial<PostSummary>): string | undefined =>
      textsOf(feedXml([post(fields)]), 'item > description')[0]
    const ogDescription = Option.some('Social')

    expect(
      description({ excerpt: Option.some('Excerpt'), ogDescription }),
    ).toBe('Excerpt')
    expect(description({ excerpt: Option.some(''), ogDescription })).toBe(
      'Social',
    )
    expect(description({})).toBe('A post')
  })
})

describe('sitemap', () => {
  test('names the home page, each section and each post, and nothing else', () => {
    expect(textsOf(sitemapXml([post({})]), 'loc')).toEqual([
      'https://faah.me/',
      'https://faah.me/thought',
      'https://faah.me/lab',
      'https://faah.me/lab/a-post',
    ])
  })
})

test('robots.txt points crawlers at the sitemap', () => {
  expect(robotsTxt).toContain('Sitemap: https://faah.me/sitemap.xml')
})
