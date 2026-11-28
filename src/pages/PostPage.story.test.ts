import { Effect, Fiber, Option } from 'effect'
import { TestClock } from 'effect/testing'
import { afterEach, beforeAll, vi } from 'vitest'

import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'

import { findLoadedPost, findPost, loadPost } from '../content'
import { CopyStatus, PostReveal } from '../post'
import { ProgressCommand } from '../reading'
import { canonicalForRoute, postRoute, sectionRoute } from '../route'
import {
  CopyLink,
  LoadPost,
  PostPage,
  ReadFragment,
  ScrollToFragment,
  ScrollToReadingProgress,
  WaitBeforeCopyReset,
} from './PostPage'
import { PostPageEvents, PostPageMessage } from './PostPageSchema'

const chaotic = Option.getOrThrow(findPost('thought', 'chaotic-pendulum'))
const unloaded = Option.getOrThrow(
  findPost('thought', 'reverse-engineering-grok-build-cli'),
)
const copyUrl = canonicalForRoute(postRoute('thought', 'chaotic-pendulum'))

// Key subscription memuat deps-nya, misalnya `postReveal:true`.
const isTicking = (s: { readonly subscriptions: ReadonlyArray<string> }) =>
  s.subscriptions.some(key => key.startsWith('postReveal'))
const revealKey = 'postReveal:true'

const sliceCount = (): number =>
  Option.getOrThrow(findLoadedPost('chaotic-pendulum')).slices.length

beforeAll(async () => {
  await loadPost('chaotic-pendulum')
})

afterEach(() => {
  vi.restoreAllMocks()
})

// Post yang sudah dimuat dan dibuka langsung: tidak ada Command di init.
const direct = () =>
  Story.make(PostPage, { summary: chaotic, initialReveal: false })

// Post yang dibuka lewat navigasi: init membaca fragment dulu.
const navigated = (fragment: string | null = null) =>
  Effect.map(
    Story.make(PostPage, { summary: chaotic, initialReveal: true }),
    s =>
      s
        .expectExact(ReadFragment)
        .resolve(
          ReadFragment,
          PostPageMessage.CompletedReadFragment({ fragment }),
        ),
  )

describe('loading the body', () => {
  it.effect('requests the body of a post that has not been loaded yet', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(PostPage, {
        summary: unloaded,
        initialReveal: true,
      })
      assert.strictEqual(s.model.load, 'Loading')
      s.expectExact(LoadPost.make({ slug: unloaded.slug }))
        .resolve(LoadPost, PostPageMessage.FailedLoadPost())
        .expectNone()
      assert.strictEqual(s.model.load, 'Failed')
    }),
  )

  it.effect('reads the fragment once the body has arrived', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(PostPage, {
        summary: unloaded,
        initialReveal: true,
      })
      s.resolve(LoadPost, PostPageMessage.SucceededLoadPost())
        .expectExact(ReadFragment)
        .resolve(
          ReadFragment,
          PostPageMessage.CompletedReadFragment({ fragment: 'fn1' }),
        )
        .expectExact(ScrollToFragment.make({ id: 'fn1' }))
        .resolve(ScrollToFragment, undefined)
      assert.strictEqual(s.model.load, 'Loaded')
      assert.deepStrictEqual(s.model.reveal, PostReveal.Complete())
    }),
  )

  it.effect(
    'reads the address fragment as decoded text, and a malformed one as raw text',
    () =>
      Effect.gen(function* () {
        window.history.replaceState(null, '', '/thought/x#caf%C3%A9')
        assert.deepStrictEqual(
          yield* ReadFragment.make().effect,
          PostPageMessage.CompletedReadFragment({ fragment: 'café' }),
        )
        window.history.replaceState(null, '', '/thought/x#%E0%A4%A')
        assert.deepStrictEqual(
          yield* ReadFragment.make().effect,
          PostPageMessage.CompletedReadFragment({ fragment: '%E0%A4%A' }),
        )
        window.history.replaceState(null, '', '/thought/x')
        assert.deepStrictEqual(
          yield* ReadFragment.make().effect,
          PostPageMessage.CompletedReadFragment({ fragment: null }),
        )
      }),
  )
})

describe('revealing the body', () => {
  it.effect(
    'a post reached by navigation starts with the opening slice and gains one per tick',
    () =>
      Effect.gen(function* () {
        const s = yield* navigated()
        assert.deepStrictEqual(
          s.model.reveal,
          PostReveal.Revealing({ shown: 1 }),
        )
        assert.isTrue(isTicking(s))

        for (let shown = 2; shown < sliceCount(); shown++) {
          s.subscription(revealKey, PostPageMessage.ElapsedPostSliceInterval())
          assert.deepStrictEqual(
            s.model.reveal,
            PostReveal.Revealing({ shown }),
          )
        }
        s.subscription(revealKey, PostPageMessage.ElapsedPostSliceInterval())
        assert.deepStrictEqual(s.model.reveal, PostReveal.Complete())
        assert.isFalse(isTicking(s))
      }),
  )

  it.effect(
    'a link that names a heading shows the whole body at once and brings it into view',
    () =>
      Effect.gen(function* () {
        const s = yield* navigated('a-late-heading')
        assert.deepStrictEqual(s.model.reveal, PostReveal.Complete())
        assert.isFalse(isTicking(s))
        s.expectExact(ScrollToFragment.make({ id: 'a-late-heading' })).resolve(
          ScrollToFragment,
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
        assert.deepStrictEqual(s.model.reveal, PostReveal.Complete())
        assert.isFalse(isTicking(s))
      }),
  )
})

describe('reading progress', () => {
  const at = (percent: number) =>
    PostPageMessage.UpdatedReadingProgress({
      progress: { percent, headings: [] },
    })

  it.effect(
    'moves the post from where the reader is, clamped to its ends',
    () =>
      Effect.gen(function* () {
        const s = yield* direct()
        s.send(at(95))
          .send(
            PostPageMessage.PressedReadingProgressKey({
              command: ProgressCommand.AdjustBy({ delta: 10 }),
            }),
          )
          .expectExact(ScrollToReadingProgress.make({ percent: 100 }))
          .resolve(ScrollToReadingProgress, undefined)
          .send(at(3))
          .send(
            PostPageMessage.PressedReadingProgressKey({
              command: ProgressCommand.AdjustBy({ delta: -5 }),
            }),
          )
          .expectExact(ScrollToReadingProgress.make({ percent: 0 }))
          .resolve(ScrollToReadingProgress, undefined)
      }),
  )

  it.effect(
    'a tick or the Home key scrolls to its own position whatever the current one',
    () =>
      Effect.gen(function* () {
        const s = yield* direct()
        s.send(at(20))
          .send(PostPageMessage.ClickedReadingTick({ percent: 40 }))
          .expectExact(ScrollToReadingProgress.make({ percent: 40 }))
          .resolve(ScrollToReadingProgress, undefined)
          .send(
            PostPageMessage.PressedReadingProgressKey({
              command: ProgressCommand.SelectAt({ percent: 0 }),
            }),
          )
          .expectExact(ScrollToReadingProgress.make({ percent: 0 }))
          .resolve(ScrollToReadingProgress, undefined)
      }),
  )
})

describe('copying the link', () => {
  it.effect(
    'copies the canonical address and confirms it until the reset comes due',
    () =>
      Effect.gen(function* () {
        const s = yield* direct()
        s.send(PostPageMessage.ClickedCopyLink())
          .expectExact(CopyLink.make({ url: copyUrl, revision: 1 }))
          .resolve(CopyLink, PostPageMessage.SucceededCopyLink({ revision: 1 }))
        assert.deepStrictEqual(s.model.copy.status, CopyStatus.Copied())

        s.expectExact(WaitBeforeCopyReset.make({ revision: 1 })).resolve(
          WaitBeforeCopyReset,
          PostPageMessage.CompletedWaitBeforeCopyReset({ revision: 1 }),
        )
        assert.deepStrictEqual(s.model.copy.status, CopyStatus.NotCopied())
      }),
  )

  it.effect(
    'a failed copy leaves the link uncopied and schedules no reset',
    () =>
      Effect.gen(function* () {
        const s = yield* direct()
        s.send(PostPageMessage.ClickedCopyLink())
          .resolve(CopyLink, PostPageMessage.FailedCopyLink({ revision: 1 }))
          .expectNone()
        assert.deepStrictEqual(s.model.copy.status, CopyStatus.NotCopied())
      }),
  )

  it.effect('a result or reset from an earlier copy is ignored', () =>
    Effect.gen(function* () {
      const s = yield* direct()
      s.send(PostPageMessage.ClickedCopyLink())
        .keepPending(CopyLink)
        .send(PostPageMessage.ClickedCopyLink())
        .resolve(
          CopyLink.make({ url: copyUrl, revision: 2 }),
          PostPageMessage.SucceededCopyLink({ revision: 2 }),
        )
        .keepPending(WaitBeforeCopyReset)
        .resolve(
          CopyLink.make({ url: copyUrl, revision: 1 }),
          PostPageMessage.SucceededCopyLink({ revision: 1 }),
        )
        .send(PostPageMessage.CompletedWaitBeforeCopyReset({ revision: 1 }))
      assert.deepStrictEqual(s.model.copy, {
        status: CopyStatus.Copied(),
        revision: 2,
      })
      s.resolve(
        WaitBeforeCopyReset,
        PostPageMessage.CompletedWaitBeforeCopyReset({ revision: 2 }),
      )
    }),
  )

  it.effect('the reset waits two seconds', () =>
    Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(
        WaitBeforeCopyReset.make({ revision: 1 }).effect,
      )
      yield* TestClock.adjust(1999)
      assert.isUndefined(fiber.pollUnsafe())
      yield* TestClock.adjust(1)
      assert.deepStrictEqual(
        yield* Fiber.join(fiber),
        PostPageMessage.CompletedWaitBeforeCopyReset({ revision: 1 }),
      )
    }),
  )
})

describe('command bodies', () => {
  it.effect('report whether the post module loaded', () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(
        yield* LoadPost.make({ slug: 'chaotic-pendulum' }).effect,
        PostPageMessage.SucceededLoadPost(),
      )
      assert.deepStrictEqual(
        yield* LoadPost.make({ slug: 'no-such-post' }).effect,
        PostPageMessage.FailedLoadPost(),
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
        yield* CopyLink.make({ url: copyUrl, revision: 3 }).effect,
        PostPageMessage.SucceededCopyLink({ revision: 3 }),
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
        yield* CopyLink.make({ url: copyUrl, revision: 4 }).effect,
        PostPageMessage.FailedCopyLink({ revision: 4 }),
      )
    }),
  )

  it.effect('reset the copied mark after two seconds', () =>
    Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(
        WaitBeforeCopyReset.make({ revision: 2 }).effect,
      )
      yield* TestClock.adjust(1999)
      assert.isUndefined(fiber.pollUnsafe())
      yield* TestClock.adjust(1)
      assert.deepStrictEqual(
        yield* Fiber.join(fiber),
        PostPageMessage.CompletedWaitBeforeCopyReset({ revision: 2 }),
      )
    }),
  )
})

describe('links inside the post', () => {
  it.effect('asks the app to navigate', () =>
    Effect.gen(function* () {
      const s = yield* direct()
      const route = sectionRoute('thought')
      s.send(PostPageMessage.ClickedInternalLink({ route })).emitted(
        PostPageEvents.RequestedNavigation({ route }),
      )
    }),
  )
})
