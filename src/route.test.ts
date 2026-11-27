import { Option } from 'effect'
import { fromString as parseUrl } from 'foldkit/url'
import { describe, expect, test } from 'vitest'

import { AppRoute, routePath, urlToAppRoute } from './route'

const urlFor = (path: string) =>
  Option.getOrThrow(parseUrl(`https://faah.me${path}`))

describe('routes', () => {
  test.each([
    AppRoute.Home(),
    AppRoute.Section({ section: 'thought' }),
    AppRoute.Section({ section: 'lab' }),
    AppRoute.Post({ section: 'thought', slug: 'chaotic-pendulum' }),
    AppRoute.Post({ section: 'lab', slug: 'reconstruct' }),
  ])('parses the path that %o prints back to the same route', route => {
    expect(urlToAppRoute(urlFor(routePath(route)))).toEqual(route)
  })

  test('accepts a post path without its trailing slash', () => {
    expect(urlToAppRoute(urlFor('/lab/reconstruct'))).toEqual(
      AppRoute.Post({ section: 'lab', slug: 'reconstruct' }),
    )
  })

  test('accepts a section path without its trailing slash', () => {
    expect(urlToAppRoute(urlFor('/lab'))).toEqual(
      AppRoute.Section({ section: 'lab' }),
    )
  })

  test.each([
    ['/lab/reconstruct/extra/', '/lab/reconstruct/extra'],
    ['/unknown-section/reconstruct/', '/unknown-section/reconstruct'],
    ['/about/', '/about'],
    ['//about//', '/about'],
  ])('treats %s as not found at its normalised path %s', (path, normalised) => {
    expect(urlToAppRoute(urlFor(path))).toEqual(
      AppRoute.NotFound({ path: normalised }),
    )
  })
})
