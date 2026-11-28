import { Effect, Option } from 'effect'
import { beforeAll } from 'vitest'

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { describe, it } from '@effect/vitest'

import { findLoadedPost, findPost, loadPost } from '../content'
import { canonicalForRoute, postRoute } from '../route'
import { DitherImages, TrackReadingProgress } from '../view/post'
import {
  CopyLink,
  LoadPost,
  PostPage,
  ReadFragment,
  ScrollToReadingProgress,
  WaitBeforeCopyReset,
} from './PostPage'
import { PostPageMessage } from './PostPageSchema'

const chaotic = Option.getOrThrow(findPost('thought', 'chaotic-pendulum'))
const reconstruct = Option.getOrThrow(findPost('lab', 'reconstruct'))
const copyUrl = canonicalForRoute(postRoute('thought', 'chaotic-pendulum'))

const sliceAt = (index: number) =>
  Locator.attr('data-post-slice', String(index))
const lastSlice = (): number =>
  Option.getOrThrow(findLoadedPost('chaotic-pendulum')).slices.length - 1
const rail = HtmlLocator.role('slider', { name: 'Reading progress' })

beforeAll(async () => {
  await loadPost('chaotic-pendulum')
})

// Body yang sudah dimuat memasang dua mount: rail dan gambar dither.
const shown = (initialReveal = false) =>
  Effect.map(HtmlScene.make(PostPage, { summary: chaotic, initialReveal }), s =>
    s.expectMount(TrackReadingProgress()).expectMount(DitherImages()),
  )

describe('post page', () => {
  it.effect('renders the title and the navigation between posts', () =>
    Effect.gen(function* () {
      const s = yield* shown()
      s.expect(
        HtmlLocator.role('heading', { name: 'Chaotic pendulum', level: 1 }),
      )
        .toExist()
        .expect(HtmlLocator.role('navigation', { name: 'Post navigation' }))
        .toExist()
    }),
  )

  it.effect(
    'reveals the rail with the action bar and the post navigation, after the title',
    () =>
      Effect.gen(function* () {
        const s = yield* shown()
        s.expect(Locator.tag('aside'))
          .toHaveAttribute('class', /\breveal-step-4\b/)
          .expect(HtmlLocator.role('navigation', { name: 'Post navigation' }))
          .toHaveAttribute('class', /\breveal-step-4\b/)
          .expect(Locator.attr('data-post-body', 'chaotic-pendulum'))
          .toHaveAttribute('class', /\breveal-prose\b/)
      }),
  )

  it.effect('a post loaded directly shows every slice', () =>
    Effect.gen(function* () {
      const s = yield* shown()
      s.expect(sliceAt(0)).toExist().expect(sliceAt(lastSlice())).toExist()
    }),
  )

  it.effect(
    'a post reached by navigation shows the opening slice, then one more per tick',
    () =>
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(PostPage, {
          summary: chaotic,
          initialReveal: true,
        })
        s.expectMount(TrackReadingProgress())
          .expectMount(DitherImages())
          .resolve(
            ReadFragment,
            PostPageMessage.CompletedReadFragment({ fragment: null }),
          )
          .expect(sliceAt(0))
          .toExist()
          .expect(sliceAt(1))
          .toBeAbsent()
          .subscription(
            'postReveal:true',
            PostPageMessage.ElapsedPostSliceInterval(),
          )
          .expect(sliceAt(1))
          .toExist()
          .expect(sliceAt(2))
          .toBeAbsent()
      }),
  )

  it.effect(
    'shows a loading state, then a failure once loading the body has failed',
    () =>
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(PostPage, {
          summary: reconstruct,
          initialReveal: false,
        })
        s.expect(Locator.text('Loading post…'))
          .toExist()
          .resolve(LoadPost, PostPageMessage.FailedLoadPost())
          .expect(Locator.text('This post could not be loaded.'))
          .toExist()
      }),
  )
})

describe('reading furniture of a post', () => {
  it.effect('the rail reports how far the reader has got', () =>
    Effect.gen(function* () {
      const s = yield* shown()
      s.expect(rail)
        .toHaveAttribute('aria-valuetext', '0% read')
        .mounted(TrackReadingProgress, { percent: 35, headings: [] })
        .expect(rail)
        .toHaveAttribute('aria-valuetext', '35% read')
    }),
  )

  it.effect('the keyboard on the rail and a tick both move the post', () =>
    Effect.gen(function* () {
      const s = yield* shown()
      s.keydown(rail, 'PageDown')
        .expectExact(ScrollToReadingProgress.make({ percent: 10 }))
        .resolve(ScrollToReadingProgress, undefined)
        .click(Locator.attr('data-reading-progress-tick', '40'))
        .expectExact(ScrollToReadingProgress.make({ percent: 40 }))
        .resolve(ScrollToReadingProgress, undefined)
    }),
  )

  it.effect(
    'the action bar links back to the section and copies the address',
    () =>
      Effect.gen(function* () {
        const s = yield* shown()
        s.expect(HtmlLocator.role('link', { name: 'Back to section' }))
          .toHaveAttribute('href', '/thought')
          .click(HtmlLocator.role('button', { name: 'Copy link to clipboard' }))
          .expectExact(CopyLink.make({ url: copyUrl, revision: 1 }))
          .resolve(CopyLink, PostPageMessage.SucceededCopyLink({ revision: 1 }))
          .expect(HtmlLocator.role('button', { name: 'Link copied' }))
          .toExist()
          .resolve(
            WaitBeforeCopyReset,
            PostPageMessage.CompletedWaitBeforeCopyReset({ revision: 1 }),
          )
          .expect(
            HtmlLocator.role('button', { name: 'Copy link to clipboard' }),
          )
          .toExist()
      }),
  )
})
