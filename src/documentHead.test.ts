import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import { syncDocumentHead } from './documentHead'
import { pageHeadOf } from './head'
import { AppRoute } from './route'

const chaoticPendulum = AppRoute.Post({
  section: 'thought',
  slug: 'chaotic-pendulum',
})

const managedMetaCount = (selector: string): number =>
  document.head.querySelectorAll(selector).length

describe('syncDocumentHead', () => {
  beforeEach(() => {
    document.head.innerHTML = [
      '<title>Chaotic pendulum</title>',
      '<link rel="canonical" href="https://faah.me/thought/chaotic-pendulum/">',
      '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
      '<meta property="og:url" content="https://faah.me/thought/chaotic-pendulum/">',
    ].join('\n')
    syncDocumentHead(pageHeadOf(chaoticPendulum))
  })

  afterEach(() => {
    document.head.innerHTML = ''
  })

  test('removes the article metadata and structured data of a post when a page is not one', () => {
    expect(managedMetaCount('meta[property="article:published_time"]')).toBe(1)
    expect(managedMetaCount('script[type="application/ld+json"]')).toBe(1)

    syncDocumentHead(pageHeadOf(AppRoute.Home()))

    expect(managedMetaCount('meta[property="article:published_time"]')).toBe(0)
    expect(managedMetaCount('meta[property="article:author"]')).toBe(0)
    expect(
      document.head.querySelector('script[type="application/ld+json"]')
        ?.textContent,
    ).toContain('"WebSite"')
    expect(
      document.head
        .querySelector('meta[property="og:type"]')
        ?.getAttribute('content'),
    ).toBe('website')
  })

  test('keeps exactly one of each managed tag across repeated navigation', () => {
    const routes = [
      AppRoute.Home(),
      chaoticPendulum,
      AppRoute.NotFound({ path: '/about' }),
      chaoticPendulum,
    ]
    routes.forEach(route => syncDocumentHead(pageHeadOf(route)))

    expect(managedMetaCount('meta[name="description"]')).toBe(1)
    expect(managedMetaCount('meta[property="og:title"]')).toBe(1)
    expect(managedMetaCount('meta[property="og:image"]')).toBe(1)
    expect(managedMetaCount('meta[name="twitter:card"]')).toBe(1)
    expect(managedMetaCount('script[type="application/ld+json"]')).toBe(1)
  })

  test('leaves the title, canonical, og:url, and favicon to the document', () => {
    syncDocumentHead(pageHeadOf(AppRoute.Home()))

    expect(document.title).toBe('Chaotic pendulum')
    expect(managedMetaCount('link[rel="canonical"]')).toBe(1)
    expect(managedMetaCount('meta[property="og:url"]')).toBe(1)
    expect(managedMetaCount('link[rel="icon"]')).toBe(1)
  })
})
