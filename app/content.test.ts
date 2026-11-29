import { Option } from 'effect'
import { describe, expect, test } from 'vitest'

import { loadPost } from '#ffi/Content.ffi.ts'
import { findPost, neighboringPosts, publishedPosts } from '#ps/Site.Content'

describe('published posts', () => {
  test('lists only published posts, newest first', () => {
    const slugs = publishedPosts.map(post => post.slug)

    expect(slugs).not.toContain('everyone-is-narcissistic-today')
    expect(slugs[0]).toBe('fear')
    expect(slugs.at(-1)).toBe('should-we-rely-on-llm')
  })

  test('finds a published post only under its own section', () => {
    expect(Option.isSome(findPost('thought')('chaotic-pendulum'))).toBe(true)
    expect(Option.isNone(findPost('lab')('chaotic-pendulum'))).toBe(true)
  })

  test('pairs each post with its older and newer neighbours in the same section', () => {
    const chaotic = Option.getOrThrow(findPost('thought')('chaotic-pendulum'))
    const { older, newer } = neighboringPosts(chaotic)

    expect(Option.getOrThrow(older).slug).toBe('should-we-rely-on-llm')
    expect(Option.getOrThrow(newer).slug).toBe(
      'reverse-engineering-grok-build-cli',
    )
  })

  test('has no older neighbour for the oldest post in its section', () => {
    const oldest = Option.getOrThrow(
      findPost('thought')('should-we-rely-on-llm'),
    )

    expect(Option.isNone(neighboringPosts(oldest).older)).toBe(true)
  })

  test('rejects loading a slug that is not published', async () => {
    await expect(loadPost('everyone-is-narcissistic-today')).rejects.toThrow(
      'no published post with slug "everyone-is-narcissistic-today"',
    )
  })
})
