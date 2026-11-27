import { Option } from 'effect'
import { fromString as parseUrl } from 'foldkit/url'
import { describe, expect, test } from 'vitest'

import { findPost, publishedPosts } from './content'
import { allSections } from './post'
import { prerenderPaths, prerenderRoutes } from './prerender'
import { AppRoute, routePath, urlToAppRoute } from './route'

describe('prerendered paths', () => {
  test('cover the home page, every section, and every published post', () => {
    expect(prerenderPaths).toEqual([
      '/',
      ...allSections.map(section => `/${section}/`),
      ...publishedPosts.map(post => `/${post.section}/${post.slug}/`),
    ])
  })

  test('name only published posts, so a draft has no page of its own', () => {
    prerenderRoutes.forEach(route =>
      AppRoute.match(route, {
        Home: () => undefined,
        Section: () => undefined,
        NotFound: () => undefined,
        Post: ({ section, slug }) =>
          expect(Option.isSome(findPost(section, slug))).toBe(true),
      }),
    )
  })

  test('parses each path back to the route it was built from', () => {
    expect(
      prerenderPaths.map(path =>
        urlToAppRoute(Option.getOrThrow(parseUrl(`https://faah.me${path}`))),
      ),
    ).toEqual(prerenderRoutes)
    expect(prerenderRoutes.map(routePath)).toEqual([...prerenderPaths])
  })
})
