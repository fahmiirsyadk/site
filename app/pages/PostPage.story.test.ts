import { Effect, Fiber, Option } from 'effect'
import { TestClock } from 'effect/testing'
import { afterEach, beforeAll, vi } from 'vitest'

import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'

import { findLoadedPost, loadPost as loadPostBody } from '#ffi/Content.ffi.ts'
import { findPost } from '#ps/Site.Content'
import {
  type PostPageMessage,
  copyLink,
  loadPost,
  postPage,
  readFragment,
  scrollToFragment,
  scrollToReadingProgress,
  waitBeforeCopyReset,
} from '#ps/Site.PostPage'
import { postRoute, sectionRoute } from '#ps/Site.Route'
import { canonicalFor } from '#ps/Site.Route'

const chaotic = Option.getOrThrow(findPost('thought')('chaotic-pendulum'))
const unloaded = Option.getOrThrow(
  findPost('thought')('reverse-engineering-grok-build-cli'),
)
const copyUrl = canonicalFor(postRoute('thought')('chaotic-pendulum'))

const isTicking = (s: { readonly subscriptions: ReadonlyArray<string> }) =>
  s.subscriptions.some(key => key.startsWith('postReveal'))
const revealKey = 'postReveal:true'

const sliceCount = (): number =>
  Option.getOrThrow(findLoadedPost('chaotic-pendulum')).slices.length

beforeAll(async () => {
  await loadPostBody('chaotic-pendulum')
})

afterEach(() => {
  vi.restoreAllMocks()
})

const direct = () =>
  Story.make(postPage, { summary: chaotic, initialReveal: false })

const navigated = (fragment: string | null = null) =>
  Effect.map(
    Story.make(postPage, { summary: chaotic, initialReveal: true }),
    s =>
      s
        .expectExact(readFragment)
        .resolve(readFragment, { _tag: 'CompletedReadFragment', fragment }),
  )

describe('loading the body', () => {
  it.effect('requests the body of a post that has not been loaded yet', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(postPage, {
        summary: unloaded,
        initialReveal: true,
      })
      assert.strictEqual(s.model.load, 'Loading')
      s.expectExact(loadPost.make({ slug: unloaded.slug }))
        .resolve(loadPost, { _tag: 'FailedLoadPost' })
        .expectNone()
      assert.strictEqual(s.model.load, 'Failed')
    }),
  )

  it.effect('reads the fragment once the body has arrived', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(postPage, {
        summary: unloaded,
        initialReveal: true,
      })
      s.resolve(loadPost, { _tag: 'SucceededLoadPost' })
        .expectExact(readFragment)
        .resolve(readFragment, {
          _tag: 'CompletedReadFragment',
          fragment: 'fn1',
        })
        .expectExact(scrollToFragment.make({ id: 'fn1' }))
        .resolve(scrollToFragment, undefined)
      assert.strictEqual(s.model.load, 'Loaded')
      assert.deepStrictEqual(s.model.reveal, { _tag: 'Complete' })
    }),
  )

  it.effect(
    'reads the address fragment as decoded text, and a malformed one as raw text',
    () =>
      Effect.gen(function* () {
        window.history.replaceState(null, '', '/thought/x#caf%C3%A9')
        assert.deepStrictEqual(yield* readFragment.make().effect, {
          _tag: 'CompletedReadFragment',
          fragment: 'café',
        })
        window.history.replaceState(null, '', '/thought/x#%E0%A4%A')
        assert.deepStrictEqual(yield* readFragment.make().effect, {
          _tag: 'CompletedReadFragment',
          fragment: '%E0%A4%A',
        })
        window.history.replaceState(null, '', '/thought/x')
        assert.deepStrictEqual(yield* readFragment.make().effect, {
          _tag: 'CompletedReadFragment',
          fragment: null,
        })
      }),
  )
})

describe('revealing the body', () => {
  it.effect(
    'a post reached by navigation starts with the opening slice and gains one per tick',
    () =>
      Effect.gen(function* () {
        const s = yield* navigated()
        assert.deepStrictEqual(s.model.reveal, { _tag: 'Revealing', shown: 1 })
        assert.isTrue(isTicking(s))

        for (let shown = 2; shown < sliceCount(); shown++) {
          s.subscription(revealKey, { _tag: 'ElapsedPostSliceInterval' })
          assert.deepStrictEqual(s.model.reveal, { _tag: 'Revealing', shown })
        }
        s.subscription(revealKey, { _tag: 'ElapsedPostSliceInterval' })
        assert.deepStrictEqual(s.model.reveal, { _tag: 'Complete' })
        assert.isFalse(isTicking(s))
      }),
  )

  it.effect(
    'a link that names a heading shows the whole body at once and brings it into view',
    () =>
      Effect.gen(function* () {
        const s = yield* navigated('a-late-heading')
        assert.deepStrictEqual(s.model.reveal, { _tag: 'Complete' })
        assert.isFalse(isTicking(s))
        s.expectExact(scrollToFragment.make({ id: 'a-late-heading' })).resolve(
          scrollToFragment,
          undefined,
        )
      }),
  )

  it.effect(
    'a post loaded directly has every slice shown and no tick running',
    () =>
      Effect.gen(function* () {
        const s = yield* direct()
        s.expectNone()
        assert.deepStrictEqual(s.model.reveal, { _tag: 'Complete' })
        assert.isFalse(isTicking(s))
      }),
  )
})

describe('reading progress', () => {
  const at = (percent: number): PostPageMessage => ({
    _tag: 'UpdatedReadingProgress',
    progress: { percent, headings: [] },
  })

  it.effect(
    'moves the post from where the reader is, clamped to its ends',
    () =>
      Effect.gen(function* () {
        const s = yield* direct()
        s.send(at(95))
          .send({
            _tag: 'PressedReadingProgressKey',
            command: { _tag: 'AdjustBy', delta: 10 },
          })
          .expectExact(scrollToReadingProgress.make({ percent: 100 }))
          .resolve(scrollToReadingProgress, undefined)
          .send(at(3))
          .send({
            _tag: 'PressedReadingProgressKey',
            command: { _tag: 'AdjustBy', delta: -5 },
          })
          .expectExact(scrollToReadingProgress.make({ percent: 0 }))
          .resolve(scrollToReadingProgress, undefined)
      }),
  )

  it.effect(
    'a tick or the Home key scrolls to its own position whatever the current one',
    () =>
      Effect.gen(function* () {
        const s = yield* direct()
        s.send(at(20))
          .send({ _tag: 'ClickedReadingTick', percent: 40 })
          .expectExact(scrollToReadingProgress.make({ percent: 40 }))
          .resolve(scrollToReadingProgress, undefined)
          .send({
            _tag: 'PressedReadingProgressKey',
            command: { _tag: 'SelectAt', percent: 0 },
          })
          .expectExact(scrollToReadingProgress.make({ percent: 0 }))
          .resolve(scrollToReadingProgress, undefined)
      }),
  )
})

describe('copying the link', () => {
  it.effect(
    'copies the canonical address and confirms it until the reset comes due',
    () =>
      Effect.gen(function* () {
        const s = yield* direct()
        s.send({ _tag: 'ClickedCopyLink' })
          .expectExact(copyLink.make({ url: copyUrl, revision: 1 }))
          .resolve(copyLink, { _tag: 'SucceededCopyLink', revision: 1 })
        assert.deepStrictEqual(s.model.copy.status, { _tag: 'Copied' })

        s.expectExact(waitBeforeCopyReset.make({ revision: 1 })).resolve(
          waitBeforeCopyReset,
          { _tag: 'CompletedWaitBeforeCopyReset', revision: 1 },
        )
        assert.deepStrictEqual(s.model.copy.status, { _tag: 'NotCopied' })
      }),
  )

  it.effect(
    'a failed copy leaves the link uncopied and schedules no reset',
    () =>
      Effect.gen(function* () {
        const s = yield* direct()
        s.send({ _tag: 'ClickedCopyLink' })
          .resolve(copyLink, { _tag: 'FailedCopyLink', revision: 1 })
          .expectNone()
        assert.deepStrictEqual(s.model.copy.status, { _tag: 'NotCopied' })
      }),
  )

  it.effect('a result or reset from an earlier copy is ignored', () =>
    Effect.gen(function* () {
      const s = yield* direct()
      s.send({ _tag: 'ClickedCopyLink' })
        .keepPending(copyLink)
        .send({ _tag: 'ClickedCopyLink' })
        .resolve(copyLink.make({ url: copyUrl, revision: 2 }), {
          _tag: 'SucceededCopyLink',
          revision: 2,
        })
        .keepPending(waitBeforeCopyReset)
        .resolve(copyLink.make({ url: copyUrl, revision: 1 }), {
          _tag: 'SucceededCopyLink',
          revision: 1,
        })
        .send({ _tag: 'CompletedWaitBeforeCopyReset', revision: 1 })
      assert.deepStrictEqual(s.model.copy, {
        status: { _tag: 'Copied' },
        revision: 2,
      })
      s.resolve(waitBeforeCopyReset, {
        _tag: 'CompletedWaitBeforeCopyReset',
        revision: 2,
      })
    }),
  )

  it.effect('the reset waits two seconds', () =>
    Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(
        waitBeforeCopyReset.make({ revision: 1 }).effect,
      )
      yield* TestClock.adjust(1999)
      assert.isUndefined(fiber.pollUnsafe())
      yield* TestClock.adjust(1)
      assert.deepStrictEqual(yield* Fiber.join(fiber), {
        _tag: 'CompletedWaitBeforeCopyReset',
        revision: 1,
      })
    }),
  )
})

describe('command bodies', () => {
  it.effect('report whether the post module loaded', () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* loadPost.make({ slug: 'chaotic-pendulum' }).effect,
        { _tag: 'SucceededLoadPost' },
      )
      assert.deepStrictEqual(
        yield* loadPost.make({ slug: 'no-such-post' }).effect,
        { _tag: 'FailedLoadPost' },
      )
    }),
  )

  const clipboard = (writeText: (text: string) => Promise<void>) =>
    vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({
      ...navigator.clipboard,
      writeText,
    })

  it.effect('copy the canonical link and report the revision', () =>
    Effect.gen(function* () {
      const writeText = vi.fn(async () => undefined)
      clipboard(writeText)
      assert.deepStrictEqual(
        yield* copyLink.make({ url: copyUrl, revision: 3 }).effect,
        { _tag: 'SucceededCopyLink', revision: 3 },
      )
      assert.deepStrictEqual(writeText.mock.calls, [[copyUrl]])
    }),
  )

  it.effect('report a refused clipboard as a failure', () =>
    Effect.gen(function* () {
      clipboard(async () => {
        throw new Error('denied')
      })
      assert.deepStrictEqual(
        yield* copyLink.make({ url: copyUrl, revision: 4 }).effect,
        { _tag: 'FailedCopyLink', revision: 4 },
      )
    }),
  )

  it.effect('reset the copied mark after two seconds', () =>
    Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(
        waitBeforeCopyReset.make({ revision: 2 }).effect,
      )
      yield* TestClock.adjust(1999)
      assert.isUndefined(fiber.pollUnsafe())
      yield* TestClock.adjust(1)
      assert.deepStrictEqual(yield* Fiber.join(fiber), {
        _tag: 'CompletedWaitBeforeCopyReset',
        revision: 2,
      })
    }),
  )
})

describe('links inside the post', () => {
  it.effect('asks the app to navigate', () =>
    Effect.gen(function* () {
      const s = yield* direct()
      const route = sectionRoute('thought')
      s.send({ _tag: 'ClickedInternalLink', route }).emitted({
        _tag: 'RequestedNavigation',
        route,
      })
    }),
  )
})
