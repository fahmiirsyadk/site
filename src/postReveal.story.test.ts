import { Array, Effect, Option, Stream } from 'effect'
import { TestClock } from 'effect/testing'
import { Command, given, message, model, story } from 'foldkit/story'
import { fromString as parseUrl } from 'foldkit/url'
import { beforeAll, describe, expect, test } from 'vitest'

import { postSliceMilliseconds } from './config'
import { findLoadedPost, loadPost } from './content'
import {
  type Model,
  SyncHead,
  initialModel,
  subscriptions,
  update,
} from './main'
import { Message } from './message'
import { PostReveal } from './post'
import { AppRoute } from './route'

const urlFor = (path: string) =>
  Option.getOrThrow(parseUrl(`https://faah.me${path}`))

const chaoticRoute = AppRoute.Post({
  section: 'thought',
  slug: 'chaotic-pendulum',
})
const chaoticPath = '/thought/chaotic-pendulum/'

const sliceCount = (): number =>
  Option.getOrThrow(findLoadedPost('chaotic-pendulum')).slices.length

const revealingOf = (current: Model): number =>
  PostReveal.match(current.postReveal, {
    Complete: () => -1,
    Revealing: ({ shown }) => shown,
  })

const isRevealing = (current: Model): boolean =>
  subscriptions.postReveal.modelToDependencies(current).isRevealing

beforeAll(async () => {
  await loadPost('chaotic-pendulum')
})

describe('a post reached by in-app navigation', () => {
  test('starts with the opening slice and gains one slice per tick until all are shown', () => {
    const total = sliceCount()
    story(
      update,
      given(initialModel(AppRoute.Home())),
      message(Message.ChangedUrl({ url: urlFor(chaoticPath) })),
      Command.resolve(
        SyncHead({ route: chaoticRoute }),
        Message.CompletedSyncHead(),
      ),
      model(current => {
        expect(revealingOf(current)).toBe(1)
        expect(isRevealing(current)).toBe(true)
      }),
      ...Array.flatMap(Array.range(2, total - 1), shown => [
        message(Message.ElapsedPostSliceInterval()),
        model((current: Model) => {
          expect(revealingOf(current)).toBe(shown)
        }),
      ]),
      message(Message.ElapsedPostSliceInterval()),
      model(current => {
        expect(current.postReveal).toEqual(PostReveal.Complete())
        expect(isRevealing(current)).toBe(false)
      }),
      message(Message.ElapsedPostSliceInterval()),
      model(current => {
        expect(current.postReveal).toEqual(PostReveal.Complete())
      }),
    )
  })

  test('shows the whole body at once when the link names a heading', () => {
    story(
      update,
      given(initialModel(AppRoute.Home())),
      message(
        Message.ChangedUrl({ url: urlFor(`${chaoticPath}#a-late-heading`) }),
      ),
      Command.resolve(
        SyncHead({ route: chaoticRoute }),
        Message.CompletedSyncHead(),
      ),
      model(current => {
        expect(current.postReveal).toEqual(PostReveal.Complete())
        expect(isRevealing(current)).toBe(false)
      }),
    )
  })

  test('stops ticking when the reader leaves mid-reveal, and starts over on return', () => {
    story(
      update,
      given(initialModel(AppRoute.Home())),
      message(Message.ChangedUrl({ url: urlFor(chaoticPath) })),
      Command.resolve(
        SyncHead({ route: chaoticRoute }),
        Message.CompletedSyncHead(),
      ),
      message(Message.ElapsedPostSliceInterval()),
      message(Message.ElapsedPostSliceInterval()),
      model(current => {
        expect(revealingOf(current)).toBe(3)
        expect(isRevealing(current)).toBe(true)
      }),
      message(Message.ChangedUrl({ url: urlFor('/') })),
      Command.resolve(
        SyncHead({ route: AppRoute.Home() }),
        Message.CompletedSyncHead(),
      ),
      model(current => {
        expect(isRevealing(current)).toBe(false)
      }),
      message(Message.ElapsedPostSliceInterval()),
      model(current => {
        expect(current.postReveal).toEqual(PostReveal.Complete())
      }),
      message(Message.ChangedUrl({ url: urlFor(chaoticPath) })),
      Command.resolve(
        SyncHead({ route: chaoticRoute }),
        Message.CompletedSyncHead(),
      ),
      model(current => {
        expect(revealingOf(current)).toBe(1)
        expect(isRevealing(current)).toBe(true)
      }),
    )
  })

  test('restarts the tick stream on every visit, so a return does not inherit the old timer', () => {
    const first = subscriptions.postReveal.modelToDependencies({
      ...initialModel(chaoticRoute),
      postReveal: PostReveal.Revealing({ shown: 1 }),
      pageGeneration: 1,
    })
    const second = subscriptions.postReveal.modelToDependencies({
      ...initialModel(chaoticRoute),
      postReveal: PostReveal.Revealing({ shown: 1 }),
      pageGeneration: 3,
    })

    expect(first).not.toEqual(second)
  })
})

describe('a post loaded directly', () => {
  test('has every slice shown and no tick running', () => {
    const direct = initialModel(chaoticRoute)

    expect(direct.postReveal).toEqual(PostReveal.Complete())
    expect(isRevealing(direct)).toBe(false)
  })
})

describe('the tick stream', () => {
  const collectedAfter = (steps: ReadonlyArray<number>) =>
    Effect.gen(function* () {
      const emitted: Array<Message> = []
      yield* subscriptions.postReveal
        .dependenciesToStream({ pageGeneration: 1, isRevealing: true })
        .pipe(
          Stream.runForEach(tick =>
            Effect.sync(() => {
              emitted.push(tick)
            }),
          ),
          Effect.forkChild,
        )
      yield* Effect.yieldNow
      return yield* Effect.forEach(steps, step =>
        TestClock.adjust(step).pipe(
          Effect.andThen(Effect.yieldNow),
          Effect.map(() => emitted.length),
        ),
      )
    }).pipe(Effect.scoped, Effect.provide(TestClock.layer()))

  test('waits one interval before the first tick, then ticks once per interval', async () => {
    const counts = await Effect.runPromise(
      collectedAfter([
        postSliceMilliseconds - 1,
        1,
        postSliceMilliseconds,
        postSliceMilliseconds * 2,
      ]),
    )

    expect(counts).toEqual([0, 1, 2, 4])
  })

  test('emits nothing while no reveal is pending', async () => {
    const emitted = await Effect.runPromise(
      subscriptions.postReveal
        .dependenciesToStream({ pageGeneration: 1, isRevealing: false })
        .pipe(Stream.runCollect),
    )

    expect(emitted).toEqual([])
  })
})
