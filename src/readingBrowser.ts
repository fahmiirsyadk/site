import { Effect, Option, Queue, Schema, Stream } from 'effect'

import { contentScrollSelector } from './config'
import {
  type FrameOutcome,
  acquireFrameLoop,
  acquireListener,
  acquireObserver,
} from './dither/browser'
import { reducedMotionQuery } from './dither/contract'
import { whenConnected } from './paint'
import {
  type Geometry,
  ReadingProgress,
  progressScrollTarget,
  readingProgressOf,
  scrollPercentage,
} from './reading'

const postProseSelector = '.post-prose'
const postHeadingSelector = 'h2, h3, h4'

const sameReadingProgress = Schema.toEquivalence(ReadingProgress)

const headingLevel = (heading: Element): number => {
  const level = Number(heading.tagName.slice(1))
  return level >= 2 && level <= 4 ? level : 2
}

const measureGeometry = (root: HTMLElement, prose: HTMLElement): Geometry => ({
  scrollTop: root.scrollTop,
  scrollHeight: root.scrollHeight,
  clientHeight: root.clientHeight,
  rootTop: root.getBoundingClientRect().top,
  headings: Array.from(
    prose.querySelectorAll<HTMLElement>(postHeadingSelector),
    heading => ({
      id: heading.id,
      level: headingLevel(heading),
      top: heading.getBoundingClientRect().top,
    }),
  ).filter(heading => heading.id !== ''),
})

// Dijalankan oleh mount di elemen layout post. Host Effect UI bisa memindah
// layout ke induk lain setelah mount mulai, jadi elemen scroll dan prose dicari
// ulang setiap frame, dan scroll didengar di document (fase capture).
export const readingProgressStream = (
  layout: HTMLElement,
): Stream.Stream<ReadingProgress> =>
  Stream.callback<ReadingProgress>(queue =>
    Effect.gen(function* () {
      yield* whenConnected(layout)

      const state: {
        measured: Option.Option<ReadingProgress>
        measuredRange: number
        emitted: Option.Option<ReadingProgress>
      } = {
        measured: Option.none(),
        measuredRange: 0,
        emitted: Option.none(),
      }

      const headingsFor = (
        root: HTMLElement,
        prose: HTMLElement,
        range: number,
      ): ReadingProgress => {
        if (Option.isSome(state.measured) && state.measuredRange === range) {
          return state.measured.value
        }
        const progress = readingProgressOf(measureGeometry(root, prose))
        state.measured = Option.some(progress)
        state.measuredRange = range
        return progress
      }

      const draw = (): FrameOutcome => {
        const root = layout.closest<HTMLElement>(contentScrollSelector)
        const prose = layout.querySelector<HTMLElement>(postProseSelector)
        if (root === null || prose === null) {
          return 'Settled'
        }
        const range = Math.max(0, root.scrollHeight - root.clientHeight)
        const progress: ReadingProgress = {
          percent: scrollPercentage(root.scrollTop, range),
          headings: headingsFor(root, prose, range).headings,
        }
        const changed = Option.match(state.emitted, {
          onNone: () => true,
          onSome: previous => !sameReadingProgress(previous, progress),
        })
        if (changed) {
          state.emitted = Option.some(progress)
          Queue.offerUnsafe(queue, progress)
        }
        return 'Settled'
      }

      const frame = yield* acquireFrameLoop(draw)
      const invalidateLayout = (): void => {
        state.measured = Option.none()
        frame.invalidate()
      }

      yield* acquireListener(
        document,
        'scroll',
        event => {
          if (event.target instanceof Node && event.target.contains(layout)) {
            frame.invalidate()
          }
        },
        { capture: true, passive: true },
      )
      const resizes = yield* acquireObserver(
        () => new ResizeObserver(invalidateLayout),
      )
      resizes.observe(layout)
      yield* acquireListener(
        document,
        'load',
        event => {
          if (event.target instanceof Node && layout.contains(event.target)) {
            invalidateLayout()
          }
        },
        true,
      )
      yield* acquireListener(layout, 'transitionend', invalidateLayout)
      yield* acquireListener(window, 'resize', invalidateLayout)

      frame.setVisible(true)
      return yield* Effect.never
    }),
  )

export const scrollToReadingProgress = (percent: number): Effect.Effect<void> =>
  Effect.sync(() => {
    const root = document.querySelector<HTMLElement>(contentScrollSelector)
    if (root === null) {
      return
    }
    const range = Math.max(0, root.scrollHeight - root.clientHeight)
    root.scrollTo({
      top: progressScrollTarget(range, percent),
      behavior: window.matchMedia(reducedMotionQuery).matches
        ? 'auto'
        : 'smooth',
    })
  })
