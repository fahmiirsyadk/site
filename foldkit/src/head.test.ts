import { describe, expect, test } from 'vitest'

import { publishedPosts } from './content'
import { headMarkup, pageHeadOf, pageHeadOfCanonical } from './head'
import { AppRoute, routePath } from './route'

const chaoticCanonical = 'https://faah.me/thought/chaotic-pendulum/'

describe('headMarkup', () => {
  test('gives a post its own description, Open Graph image and BlogPosting data', () => {
    const head = headMarkup(pageHeadOfCanonical(chaoticCanonical))

    expect(head).toContain(
      '<meta name="description" content="Thought on the swing between self-compassion and self-judgment - the room we swing in keeps moving, and what actually shortens the arc.">',
    )
    expect(head).toContain(
      '<meta property="og:image" content="https://faah.me/assets/banners/pendulum.png">',
    )
    expect(head).toContain('"@type":"BlogPosting"')
    expect(head).toContain('"datePublished":"2026-06-22T06:30:00+07:00"')
  })

  test('escapes quotes in post metadata before it reaches the attribute', () => {
    const head = headMarkup(pageHeadOfCanonical(chaoticCanonical))

    expect(head).toContain(
      'content="Chaotic Pendulum: Compassion, Judgment, and the Room That Won&#39;t Sit Still"',
    )
  })

  test('gives an unknown page the site description and no post metadata', () => {
    const head = headMarkup(pageHeadOfCanonical(undefined))

    expect(head).toContain('<meta property="og:type" content="website">')
    expect(head).not.toContain('BlogPosting')
    expect(head).not.toContain('og:image')
  })
})

describe('page head description', () => {
  test('is the same for a route as for the canonical URL that route prints', () => {
    publishedPosts.forEach(post => {
      const route = AppRoute.Post({ section: post.section, slug: post.slug })
      const canonical = `https://faah.me${routePath(route)}`

      expect(pageHeadOf(route)).toEqual(pageHeadOfCanonical(canonical))
    })
  })

  test('gives the home route the same site head as an unknown canonical', () => {
    expect(headMarkup(pageHeadOf(AppRoute.Home()))).toEqual(
      headMarkup(pageHeadOfCanonical(undefined)),
    )
  })
})
