import { Effect, Option } from 'effect'
import { describe, expect, test } from 'vitest'

import { Router } from '@effect/ui'
import { HtmlServer } from '@effect/ui/html'

import { App } from './App'
import { siteDescription, siteUrl } from './config'
import { pageHeadFor, pageHeadOf } from './head'
import { metaForRoute } from './meta'
import {
  AppRoute,
  homeRoute,
  postRoute,
  routePath,
  sectionRoute,
} from './route'
import { staticHeadMarkup } from './staticHead'

const chaoticPendulum = postRoute('thought', 'chaotic-pendulum')

const structuredDataOf = (route: AppRoute): unknown =>
  pageHeadOf(route).structuredData

// Head yang ditulis server untuk route itu, lewat render App yang sama
// dengan layerHttp.
const renderedHead = (route: AppRoute): Promise<string> =>
  HtmlServer.renderToHtml(App, Router.props(AppRoute)).pipe(
    Effect.map(rendered => rendered.head),
    Effect.provide(Router.memory({ routes: AppRoute, url: routePath(route) })),
    Effect.runPromise,
  )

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
    const route = postRoute('thought', 'should-we-rely-on-llm')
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
    const route = postRoute('thought', 'should-we-rely-on-llm')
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
    expect(head.structuredData).toMatchObject({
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
      url: `${siteUrl}/thought/chaotic-pendulum`,
      datePublished: '2026-06-22T06:30:00+07:00',
    })
  })

  test('keeps quotes in post metadata inside the attribute', async () => {
    const head = new DOMParser().parseFromString(
      `<head>${await renderedHead(chaoticPendulum)}</head>`,
      'text/html',
    )

    expect(
      head.querySelector('meta[property="og:title"]')?.getAttribute('content'),
    ).toBe(
      "Chaotic Pendulum: Compassion, Judgment, and the Room That Won't Sit Still",
    )
  })

  test('writes the canonical URL and the structured data into the server head', async () => {
    const head = await renderedHead(chaoticPendulum)

    expect(head).toContain(
      `<link rel="canonical" href="${siteUrl}/thought/chaotic-pendulum"`,
    )
    expect(head).toContain('<script type="application/ld+json"')
    expect(head).toContain('"@type":"BlogPosting"')
  })
})

describe('site head', () => {
  test('describes the home page as the website with its own description', () => {
    expect(contentOf(homeRoute, 'description')).toBe(siteDescription)
    expect(contentOf(homeRoute, 'og:type')).toBe('website')
    expect(structuredDataOf(homeRoute)).toMatchObject({
      '@type': 'WebSite',
      url: siteUrl,
    })
  })

  test('gives a page that is not a post the default card', () => {
    expect(contentOf(homeRoute, 'og:image')).toBe(
      `${siteUrl}/assets/social/default.png`,
    )
  })

  test('leaves the article metadata off a page that is not an article', () => {
    expect(contentOf(homeRoute, 'article:published_time')).toBeUndefined()
    expect(contentOf(sectionRoute('lab'), 'article:author')).toBeUndefined()
  })

  test('titles a section with its name and the site name in the social title', () => {
    expect(contentOf(sectionRoute('lab'), 'og:title')).toBe('lab - Faah')
  })

  test('gives an unknown path the not-found description and no article metadata', () => {
    const route = Option.getOrThrow(AppRoute.parse('/about'))

    expect(contentOf(route, 'description')).toBe(
      'There is nothing at this address.',
    )
    expect(contentOf(route, 'article:published_time')).toBeUndefined()
  })

  test('includes the favicon and the anti-flash theme script in the document head', () => {
    const markup = staticHeadMarkup

    expect(markup).toContain(
      '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    )
    expect(markup).toContain("localStorage.getItem('theme')")
    expect(markup).toContain(
      '<link rel="preload" href="/fonts/InterVariable.woff2"',
    )
  })

  test('lets a reader discover the feed', () => {
    expect(staticHeadMarkup).toContain(
      '<link rel="alternate" type="application/rss+xml" title="Faah feed" href="/feed.xml">',
    )
  })
})
