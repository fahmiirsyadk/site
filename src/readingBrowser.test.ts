import { Effect, Fiber, Stream } from 'effect'
import { afterEach, describe, expect, test, vi } from 'vitest'

import {
  readingProgressStream,
  scrollToReadingProgress,
} from '../ps/output/Site.ReadingBrowser/index.js'
import { reducedMotionQuery } from './dither/contract'
import { type ReadingProgress } from './reading'

const nextFrame = (): Promise<void> =>
  new Promise(resolve => {
    requestAnimationFrame(() => {
      resolve()
    })
  })

const settle = (): Promise<void> =>
  new Promise(resolve => {
    setTimeout(resolve, 0)
  })

const mountPost = (): HTMLElement => {
  document.body.innerHTML = `
    <div id="content-scroll">
      <div data-post-layout="true">
        <div class="post-prose"><h2 id="intro">Intro</h2></div>
      </div>
    </div>`
  const root = document.querySelector<HTMLElement>('#content-scroll')
  if (root === null) {
    throw new Error('the scroll container was not mounted')
  }
  Object.defineProperties(root, {
    scrollHeight: { value: 2000, configurable: true },
    clientHeight: { value: 1000, configurable: true },
  })
  return root
}

const startWatching = (received: Array<ReadingProgress>) =>
  Effect.runFork(
    Stream.runForEach(readingProgressStream(postLayout()), progress =>
      Effect.sync(() => {
        received.push(progress)
      }),
    ),
  )

const postLayout = (): HTMLElement => {
  const layout = document.querySelector<HTMLElement>('[data-post-layout]')
  if (layout === null) {
    throw new Error('the post layout was not mounted')
  }
  return layout
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('watching the reading progress', () => {
  test('reports at most one change per frame and nothing for a frame that did not move', async () => {
    const root = mountPost()
    const received: Array<ReadingProgress> = []
    const watcher = startWatching(received)
    await vi.waitFor(() => {
      expect(received).toHaveLength(1)
    })

    root.scrollTop = 500
    root.dispatchEvent(new Event('scroll'))
    root.dispatchEvent(new Event('scroll'))
    root.dispatchEvent(new Event('scroll'))
    await nextFrame()
    await vi.waitFor(() => {
      expect(received).toHaveLength(2)
    })
    expect(received[1]?.percent).toBe(50)

    root.dispatchEvent(new Event('scroll'))
    await nextFrame()
    await settle()
    expect(received).toHaveLength(2)

    await Effect.runPromise(Fiber.interrupt(watcher))
  })

  test('stops listening to the page once the post is left', async () => {
    const root = mountPost()
    const received: Array<ReadingProgress> = []
    const watcher = startWatching(received)
    await vi.waitFor(() => {
      expect(received).toHaveLength(1)
    })

    await Effect.runPromise(Fiber.interrupt(watcher))
    root.scrollTop = 800
    root.dispatchEvent(new Event('scroll'))
    await nextFrame()
    await settle()

    expect(received).toHaveLength(1)
  })
})

describe('scrolling to a reading progress', () => {
  const originalMatchMedia = window.matchMedia.bind(window)

  const scrollTo = (reduced: boolean) => {
    const root = mountPost()
    const spy = vi.fn()
    root.scrollTo = spy
    vi.spyOn(window, 'matchMedia').mockImplementation(query => {
      const list = originalMatchMedia(query)
      Object.defineProperty(list, 'matches', {
        value: reduced && query === reducedMotionQuery,
      })
      return list
    })
    Effect.runSync(scrollToReadingProgress(50))
    return spy
  }

  test('scrolls instantly when reduced motion is preferred and smoothly otherwise', () => {
    expect(scrollTo(true)).toHaveBeenCalledWith({ top: 500, behavior: 'auto' })
    expect(scrollTo(false)).toHaveBeenCalledWith({
      top: 500,
      behavior: 'smooth',
    })
  })
})
