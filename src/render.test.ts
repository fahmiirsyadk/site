import { Effect, Layer, Option } from 'effect'
import { afterEach, beforeEach, vi } from 'vitest'

import { Router } from '@effect/ui'
import { ssr } from '@effect/ui/html/testing'
import { TestHost } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'

import { App } from './App'
import { findLoadedPost, loadPost } from './content'
import { AppRoute } from './route'

const postPath = '/thought/chaotic-pendulum'

const RenderTest = (url: string) =>
  Router.memory({ routes: AppRoute, url }).pipe(
    Layer.provideMerge(TestHost.layer()),
  )

// Setelah hydrate, mount hollow mark mengambil mesh-nya. Di sini tidak ada
// server, jadi request itu dijawab 404 dan mark tetap pada bentuk awalnya.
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
      yield* Effect.promise(() => loadPost('chaotic-pendulum'))
      const result = yield* ssr(App, Router.props(AppRoute))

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
      yield* Effect.promise(() => loadPost('chaotic-pendulum'))
      const post = Option.getOrThrow(findLoadedPost('chaotic-pendulum'))
      const result = yield* ssr(App, Router.props(AppRoute))

      assert.isAbove(post.slices.length, 1)
      post.slices.forEach((_, index) => {
        assert.include(result.html, `data-post-slice="${index}"`)
      })
      assert.notInclude(result.html, `data-post-slice="${post.slices.length}"`)
    }).pipe(Effect.scoped, Effect.provide(RenderTest(postPath))),
  )
})
