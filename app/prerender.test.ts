import { Option } from 'effect'
import { describe, expect, test } from 'vitest'

import { findPost, publishedPosts } from '#ps/Site.Content'
import { allSections } from '#ps/Site.Post'
import { pageStatus, prerenderPaths, prerenderRoutes } from '#ps/Site.Prerender'
import { parseRoute, postRoute, routePath } from '#ps/Site.Route'

describe('prerendered paths', () => {
  test('cover the home page, every section, and every published post', () => {
    expect(prerenderPaths).toEqual([
      '/',
      ...allSections.map(section => `/${section}`),
      ...publishedPosts.map(post => `/${post.section}/${post.slug}`),
    ])
  })

  test('name only published posts, so a draft has no page of its own', () => {
    prerenderRoutes.forEach(route => {
      if (route._tag === 'Post') {
        expect(
          Option.isSome(findPost(route.params.section)(route.params.slug)),
        ).toBe(true)
      }
    })
  })

  test('parses each path back to the route it was built from', () => {
    expect(
      prerenderPaths.map(path => Option.getOrThrow(parseRoute(path))),
    ).toEqual(prerenderRoutes)
    expect(prerenderRoutes.map(routePath)).toEqual([...prerenderPaths])
  })
})

describe('page status', () => {
  test('is 200 for every prerendered page', () => {
    expect(prerenderRoutes.map(pageStatus)).toEqual(
      prerenderRoutes.map(() => 200),
    )
  })

  test('is 404 for a post slug that was never published', () => {
    expect(pageStatus(postRoute('thought')('no-such-post'))).toBe(404)
  })

  test('is 404 for a path no route matches', () => {
    expect(pageStatus(Option.getOrThrow(parseRoute('/about')))).toBe(404)
  })
})
