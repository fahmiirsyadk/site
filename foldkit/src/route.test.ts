import { Option } from 'effect'
import { fromString as parseUrl } from 'foldkit/url'
import { describe, expect, test } from 'vitest'

import { AppRoute, routePath, urlToAppRoute } from './route'

const urlFor = (path: string) =>
  Option.getOrThrow(parseUrl(`https://faah.me${path}`))

describe('routes', () => {
  test.each([
    AppRoute.Home(),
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

  test.each([
    '/thought/',
    '/lab/reconstruct/extra/',
    '/unknown-section/reconstruct/',
    '/about/',
  ])('treats %s as not found, carrying the path', path => {
    expect(urlToAppRoute(urlFor(path))).toEqual(AppRoute.NotFound({ path }))
  })
})
