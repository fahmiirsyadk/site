import { Effect, Layer, Option } from 'effect'
import { afterEach, beforeEach, vi } from 'vitest'

import { Router } from '@effect/ui'
import { ssr } from '@effect/ui/html/testing'
import { TestHost } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'

import { findLoadedPost, loadPost as loadPostBody } from '#ffi/Content.ffi.ts'
import { app } from '#ps/Site.App'
import { appRoutes } from '#ps/Site.Route'

const postPath = '/thought/chaotic-pendulum'

const RenderTest = (url: string) =>
  Router.memory({ routes: appRoutes, url }).pipe(
    Layer.provideMerge(TestHost.layer()),
  )

beforeEach(() => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(null, { status: 404 }),
  )
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('rendered post page', () => {
  it.effect('puts the post body into the server markup with heading ids', () =>
    Effect.gen(function* () {
      yield* Effect.promise(() => loadPostBody('chaotic-pendulum'))
      const result = yield* ssr(app, Router.props(appRoutes))

      assert.include(result.html, 'There is a particular kind of exhaustion')
      assert.include(
        result.html,
        '<h2 id="the-walk-back-down-the-mountain" tabindex="-1">',
      )
      assert.include(result.adopted, `/App/PostPage[${postPath}]`)
    }).pipe(Effect.scoped, Effect.provide(RenderTest(postPath))),
  )

  it.effect('renders every slice of a post that was loaded directly', () =>
    Effect.gen(function* () {
      yield* Effect.promise(() => loadPostBody('chaotic-pendulum'))
      const post = Option.getOrThrow(findLoadedPost('chaotic-pendulum'))
      const result = yield* ssr(app, Router.props(appRoutes))

      assert.isAbove(post.slices.length, 1)
      post.slices.forEach((_, index) => {
        assert.include(result.html, `data-post-slice="${index}"`)
      })
      assert.notInclude(result.html, `data-post-slice="${post.slices.length}"`)
    }).pipe(Effect.scoped, Effect.provide(RenderTest(postPath))),
  )
})
