import { Effect, Option, Random, type Scope } from 'effect'

import { waitForIdle } from '../dither/browser'
import { reducedMotionQuery } from '../dither/contract'
import {
  scribbleCycleMilliseconds,
  scribbleEasing,
  scribbleKeyframes,
  scribblePathAt,
  scribbleVariantCount,
  selectScribble,
} from './plan'

export const scribbleKey = 'random-scribble'
export const scribblePathKey = 'random-scribble-path'
const scribblePathSelector = `[data-${scribblePathKey}]`

type ScribbleLive = { maybePrevious: Option.Option<number> }

const prefersReducedMotion = Effect.sync(
  () => window.matchMedia(reducedMotionQuery).matches,
)

const stageVariant = (
  path: SVGPathElement,
  live: ScribbleLive,
  reduceMotion: boolean,
): Effect.Effect<number> =>
  Effect.gen(function* () {
    const candidate = yield* Random.nextIntBetween(0, scribbleVariantCount, {
      halfOpen: true,
    })
    const index = selectScribble(live.maybePrevious, candidate)
    live.maybePrevious = Option.some(index)
    return yield* Effect.sync(() => {
      path.setAttribute('d', scribblePathAt(index))
      const pathLength = path.getTotalLength()
      const dash = String(pathLength)
      path.style.strokeDasharray = `${dash} ${dash}`
      path.style.strokeDashoffset = reduceMotion ? '0' : dash
      path.style.visibility = 'visible'
      return pathLength
    })
  })

const playCycle = (
  path: SVGPathElement,
  pathLength: number,
): Effect.Effect<void> =>
  Effect.callback<void>(resume => {
    const animation = path.animate([...scribbleKeyframes(pathLength)], {
      duration: scribbleCycleMilliseconds,
      easing: scribbleEasing,
      fill: 'forwards',
    })
    animation.onfinish = () => resume(Effect.void)
    return Effect.sync(() => {
      animation.onfinish = null
      animation.cancel()
    })
  })

export const attachScribble = (
  element: Element,
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    const path = element.querySelector(scribblePathSelector)
    if (!(path instanceof SVGPathElement)) {
      return
    }
    yield* waitForIdle
    const reduceMotion = yield* prefersReducedMotion
    const live: ScribbleLive = { maybePrevious: Option.none() }
    if (reduceMotion) {
      yield* stageVariant(path, live, true)
      return
    }
    yield* Effect.forkScoped(
      Effect.forever(
        stageVariant(path, live, false).pipe(
          Effect.flatMap(pathLength => playCycle(path, pathLength)),
        ),
      ),
    )
  })
