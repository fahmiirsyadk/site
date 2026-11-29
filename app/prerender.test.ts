import { Option } from 'effect'
import { describe, expect, test } from 'vitest'

import { pageStatus, prerenderPaths, prerenderRoutes } from './prerender'
import { AppRoute, postRoute, routePath } from './route'

import { findPost, publishedPosts } from '#ps/Site.Content'
import { allSections } from '#ps/Site.Post'

describe('prerendered paths', () => {
  test('cover the home page, every section, and every published post', () => {
    expect(prerenderPaths).toEqual([
      '/',
      ...allSections.map(section => `/${section}`),
      ...publishedPosts.map(post => `/${post.section}/${post.slug}`),
    ])
  })

  test('name only published posts, so a draft has no page of its own', () => {
    prerenderRoutes.forEach(route =>
      AppRoute.match(route, {
        Home: () => undefined,
        Section: () => undefined,
        NotFound: () => undefined,
        Post: ({ params }) =>
          expect(Option.isSome(findPost(params.section)(params.slug))).toBe(
            true,
          ),
      }),
    )
  })

  test('parses each path back to the route it was built from', () => {
    expect(
      prerenderPaths.map(path => Option.getOrThrow(AppRoute.parse(path))),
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
    expect(pageStatus(postRoute('thought', 'no-such-post'))).toBe(404)
  })

  test('is 404 for a path no route matches', () => {
    expect(pageStatus(Option.getOrThrow(AppRoute.parse('/about')))).toBe(404)
  })
})
