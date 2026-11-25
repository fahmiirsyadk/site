import { describe, expect, test } from 'vitest'

import { pageHead } from './head'

describe('pageHead', () => {
  test('gives a post its own description, Open Graph image and BlogPosting data', () => {
    const head = pageHead('https://faah.me/thought/chaotic-pendulum/')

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
    const head = pageHead('https://faah.me/thought/chaotic-pendulum/')

    expect(head).toContain(
      'content="Chaotic Pendulum: Compassion, Judgment, and the Room That Won&#39;t Sit Still"',
    )
  })

  test('gives an unknown page the site description and no post metadata', () => {
    const head = pageHead(undefined)

    expect(head).toContain('<meta property="og:type" content="website">')
    expect(head).not.toContain('BlogPosting')
  })
})
