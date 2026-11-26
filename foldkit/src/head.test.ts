import { Option } from 'effect'
import { describe, expect, test } from 'vitest'

import { siteDescription, siteUrl } from './config'
import { headMarkup, pageHeadFor, pageHeadOf } from './head'
import { jsonLdScript, metaForRoute } from './meta'
import { AppRoute } from './route'

const chaoticPendulum = AppRoute.Post({
  section: 'thought',
  slug: 'chaotic-pendulum',
})

const structuredDataOf = (route: AppRoute): unknown =>
  JSON.parse(pageHeadOf(route).structuredData)

const contentOf = (route: AppRoute, key: string): string | undefined =>
  pageHeadOf(route).meta.find(tag => tag.key === key)?.content

describe('post head', () => {
  test('gives the post its own description and social title, and its card even when it has an ogImage', () => {
    expect(contentOf(chaoticPendulum, 'description')).toBe(
      'Thought on the swing between self-compassion and self-judgment - the room we swing in keeps moving, and what actually shortens the arc.',
    )
    expect(contentOf(chaoticPendulum, 'og:title')).toBe(
      "Chaotic Pendulum: Compassion, Judgment, and the Room That Won't Sit Still",
    )
    expect(contentOf(chaoticPendulum, 'og:image')).toBe(
      `${siteUrl}/assets/social/thought/chaotic-pendulum.png`,
    )
  })

  test('gives a post without an ogImage the card at its section and slug, described', () => {
    const route = AppRoute.Post({
      section: 'thought',
      slug: 'should-we-rely-on-llm',
    })
    const card = `${siteUrl}/assets/social/thought/should-we-rely-on-llm.png`

    expect(contentOf(route, 'og:image')).toBe(card)
    expect(contentOf(route, 'twitter:image')).toBe(card)
    expect(structuredDataOf(route)).toMatchObject({ image: { url: card } })
    expect(contentOf(route, 'og:image:width')).toBe('1200')
    expect(contentOf(route, 'og:image:height')).toBe('630')
    expect(contentOf(route, 'og:image:type')).toBe('image/png')
    expect(contentOf(route, 'og:image:alt')).toBe(
      'Should we rely on LLMs? — Faah',
    )
    expect(contentOf(route, 'twitter:image:alt')).toBe(
      'Should we rely on LLMs? — Faah',
    )
  })

  test('writes the structured data image as an ImageObject describing the card', () => {
    const route = AppRoute.Post({
      section: 'thought',
      slug: 'should-we-rely-on-llm',
    })
    const card = `${siteUrl}/assets/social/thought/should-we-rely-on-llm.png`

    expect(structuredDataOf(route)).toMatchObject({
      image: {
        '@type': 'ImageObject',
        url: card,
        contentUrl: card,
        width: 1200,
        height: 630,
        encodingFormat: 'image/png',
        caption: 'Should we rely on LLMs? — Faah',
      },
    })
  })

  test('names no image size, type or description it does not know', () => {
    const unknown = {
      ...metaForRoute(chaoticPendulum),
      imageDetails: Option.none(),
    }
    const head = pageHeadFor(chaoticPendulum, unknown)
    const keys = head.meta.map(tag => tag.key)

    expect(keys).toContain('og:image')
    expect(keys).toContain('twitter:image')
    ;[
      'og:image:width',
      'og:image:height',
      'og:image:type',
      'og:image:alt',
      'twitter:image:alt',
    ].forEach(key => expect(keys).not.toContain(key))
    expect(JSON.parse(head.structuredData)).toMatchObject({
      image: unknown.image,
    })
  })

  test('describes the post as an article published on its date', () => {
    expect(contentOf(chaoticPendulum, 'og:type')).toBe('article')
    expect(contentOf(chaoticPendulum, 'article:published_time')).toBe(
      '2026-06-22T06:30:00+07:00',
    )
    expect(structuredDataOf(chaoticPendulum)).toMatchObject({
      '@type': 'BlogPosting',
      headline: 'Chaotic pendulum',
      url: `${siteUrl}/thought/chaotic-pendulum/`,
      datePublished: '2026-06-22T06:30:00+07:00',
    })
  })

  test('escapes quotes in post metadata before it reaches the attribute', () => {
    expect(headMarkup(chaoticPendulum)).toContain(
      'content="Chaotic Pendulum: Compassion, Judgment, and the Room That Won&#39;t Sit Still"',
    )
  })

  test('keeps script-closing text inside the structured data from ending the script', () => {
    const route = chaoticPendulum
    const hostile = { ...metaForRoute(route), title: '</script><script>' }
    const json = jsonLdScript(route, hostile)

    expect(json).not.toContain('</script>')
    expect(JSON.parse(json)).toMatchObject({ headline: '</script><script>' })
  })
})

describe('site head', () => {
  test('describes the home page as the website with its own description', () => {
    expect(contentOf(AppRoute.Home(), 'description')).toBe(siteDescription)
    expect(contentOf(AppRoute.Home(), 'og:type')).toBe('website')
    expect(structuredDataOf(AppRoute.Home())).toMatchObject({
      '@type': 'WebSite',
      url: siteUrl,
    })
  })

  test('gives a page that is not a post the default card', () => {
    expect(contentOf(AppRoute.Home(), 'og:image')).toBe(
      `${siteUrl}/assets/social/default.png`,
    )
  })

  test('leaves the article metadata off a page that is not an article', () => {
    expect(contentOf(AppRoute.Home(), 'article:published_time')).toBeUndefined()
    expect(
      contentOf(AppRoute.Section({ section: 'lab' }), 'article:author'),
    ).toBeUndefined()
  })

  test('titles a section with its name and the site name in the social title', () => {
    expect(contentOf(AppRoute.Section({ section: 'lab' }), 'og:title')).toBe(
      'lab - Faah',
    )
  })

  test('gives an unknown path the not-found description and no article metadata', () => {
    const route = AppRoute.NotFound({ path: '/about' })

    expect(contentOf(route, 'description')).toBe(
      'There is nothing at this address.',
    )
    expect(contentOf(route, 'article:published_time')).toBeUndefined()
  })

  test('includes the favicon and the anti-flash theme script in the document head', () => {
    const markup = headMarkup(AppRoute.Home())

    expect(markup).toContain(
      '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    )
    expect(markup).toContain("localStorage.getItem('theme')")
    expect(markup).toContain(
      '<link rel="preload" href="/fonts/InterVariable.woff2"',
    )
  })

  test('lets a reader discover the feed', () => {
    expect(headMarkup(AppRoute.Home())).toContain(
      '<link rel="alternate" type="application/rss+xml" title="Faah feed" href="/feed.xml">',
    )
  })
})
