import { Option } from 'effect'
import { describe, expect, test } from 'vitest'

import {
  AppRoute,
  homeRoute,
  postRoute,
  routePath,
  sectionRoute,
} from './route'

import { canonicalFor, notFoundPathOf } from '#ps/Site.Route'

const parsed = (path: string): AppRoute =>
  Option.getOrThrow(AppRoute.parse(path))

describe('routes', () => {
  test.each([
    homeRoute,
    sectionRoute('thought'),
    sectionRoute('lab'),
    postRoute('thought', 'chaotic-pendulum'),
    postRoute('lab', 'reconstruct'),
  ])('parses the path that %o prints back to the same route', route => {
    expect(parsed(routePath(route))).toEqual(route)
  })

  test('prints paths without a trailing slash', () => {
    expect(routePath(sectionRoute('lab'))).toBe('/lab')
    expect(routePath(postRoute('lab', 'reconstruct'))).toBe('/lab/reconstruct')
    expect(canonicalFor(postRoute('lab', 'reconstruct'))).toBe(
      'https://faah.me/lab/reconstruct',
    )
  })

  test.each([
    ['/lab/reconstruct/extra', '/lab/reconstruct/extra'],
    ['/unknown-section/reconstruct', '/unknown-section/reconstruct'],
    ['/about', '/about'],
  ])('treats %s as not found at %s', (path, notFoundPath) => {
    const route = parsed(path)
    expect(route._tag).toBe('NotFound')
    expect(notFoundPathOf(route)).toBe(notFoundPath)
  })
})
