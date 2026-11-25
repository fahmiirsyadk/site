import { describe, expect, test } from 'vitest'

import { siteDescription, siteUrl } from './config'
import { headMarkup, pageHeadOf } from './head'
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
  test('gives the post its own description, social title and image', () => {
    expect(contentOf(chaoticPendulum, 'description')).toBe(
      'Thought on the swing between self-compassion and self-judgment - the room we swing in keeps moving, and what actually shortens the arc.',
    )
    expect(contentOf(chaoticPendulum, 'og:title')).toBe(
      "Chaotic Pendulum: Compassion, Judgment, and the Room That Won't Sit Still",
    )
    expect(contentOf(chaoticPendulum, 'og:image')).toBe(
      `${siteUrl}/assets/banners/pendulum.png`,
    )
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
