import { Effect, FiberHandle, Option, Schedule, type Scope } from 'effect'

import {
  darkClassName,
  labInteractionHovered,
  labInteractionKey,
} from '../config'
import {
  type FrameOutcome,
  acquireFrameLoop,
  acquireListener,
  acquireObserver,
} from '../dither/browser'
import { reducedMotionQuery } from '../dither/contract'
import {
  type PointerKind,
  type RenderLayout,
  type SeaState,
  type SeaUniforms,
  applyPointer,
  initialSeaState,
  isSameUniforms,
  renderLayout,
  seaFrame,
} from './simulation'
import {
  type SeaRenderer,
  acquireSeaContext,
  acquireSeaRenderer,
} from './webgl'

export const seaStateAttribute = 'data-sea'

export type SeaStatus = 'starting' | 'retrying' | 'ready' | 'lost' | 'failed'

const markStatus = (canvas: HTMLCanvasElement, status: SeaStatus): void => {
  canvas.setAttribute(seaStateAttribute, status)
}

const labInteractionAttribute = `data-${labInteractionKey}`
const visibilityMargin = '120px'
const idleDeadlineMilliseconds = 250
const contextRetrySpacing = '500 millis'
const contextRetryTimes = 40

const waitForIdle = Effect.callback<void>(resume => {
  const requestIdle: typeof window.requestIdleCallback | undefined =
    window.requestIdleCallback
  if (requestIdle !== undefined) {
    const handle = window.requestIdleCallback(() => resume(Effect.void), {
      timeout: idleDeadlineMilliseconds,
    })
    return Effect.sync(() => window.cancelIdleCallback(handle))
  }
  const frame = window.requestAnimationFrame(() => resume(Effect.void))
  return Effect.sync(() => window.cancelAnimationFrame(frame))
})

const readLabHover = (parent: Option.Option<HTMLElement>): number =>
  Option.exists(
    parent,
    element =>
      element.getAttribute(labInteractionAttribute) === labInteractionHovered,
  )
    ? 1
    : 0

const isDarkTheme = (): boolean =>
  document.documentElement.classList.contains(darkClassName)

type SeaLive = {
  state: SeaState
  maybeLayout: Option.Option<RenderLayout>
  maybePrevious: Option.Option<SeaUniforms>
  labHoverTarget: number
  isDark: boolean
  isIntersecting: boolean
  hasDrawn: boolean
}

const pointerKinds: ReadonlyArray<readonly [string, PointerKind]> = [
  ['pointerdown', 'Down'],
  ['pointermove', 'Move'],
  ['pointerup', 'Up'],
  ['pointercancel', 'Up'],
]

const animate = (
  canvas: HTMLCanvasElement,
  renderer: SeaRenderer,
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    const parent = Option.fromNullishOr(canvas.parentElement)
    const startedAt = performance.now()
    const reduceMotion = window.matchMedia(reducedMotionQuery).matches
    const labHoverTarget = readLabHover(parent)
    const live: SeaLive = {
      state: initialSeaState(startedAt, labHoverTarget),
      maybeLayout: Option.none(),
      maybePrevious: Option.none(),
      labHoverTarget,
      isDark: isDarkTheme(),
      isIntersecting: false,
      hasDrawn: false,
    }

    const draw = (layout: RenderLayout, timestamp: number): void => {
      const frame = seaFrame(live.state, {
        timestamp,
        startedAt,
        labHoverTarget: live.labHoverTarget,
        scene: { width: layout.sceneWidth, height: layout.sceneHeight },
        isDark: live.isDark,
        reduceMotion,
      })
      live.state = frame.state
      const isUnchanged = Option.exists(live.maybePrevious, previous =>
        isSameUniforms(previous, frame.uniforms),
      )
      if (isUnchanged) {
        return
      }
      renderer.draw(layout, frame.uniforms)
      live.maybePrevious = Option.some(frame.uniforms)
      if (!live.hasDrawn) {
        live.hasDrawn = true
        markStatus(canvas, 'ready')
      }
    }

    const loop = yield* acquireFrameLoop((timestamp): FrameOutcome => {
      if (renderer.isLost()) {
        return 'Settled'
      }
      Option.match(live.maybeLayout, {
        onNone: () => undefined,
        onSome: layout => draw(layout, timestamp),
      })
      return reduceMotion ? 'Settled' : 'Continue'
    })

    const applyLayout = (): void => {
      const { width, height } = canvas.getBoundingClientRect()
      if (width < 1 || height < 1) {
        return
      }
      const layout = renderLayout({ width, height }, window.devicePixelRatio)
      live.maybeLayout = Option.some(layout)
      live.maybePrevious = Option.none()
      canvas.width = layout.canvasWidth
      canvas.height = layout.canvasHeight
      renderer.resize(layout)
      loop.invalidate()
    }

    yield* Effect.forEach(
      pointerKinds,
      ([type, kind]) =>
        acquireListener(
          canvas,
          type,
          event => {
            if (!(event instanceof PointerEvent)) {
              return
            }
            if (kind === 'Down') {
              canvas.setPointerCapture(event.pointerId)
            }
            event.preventDefault()
            const { width, height } = canvas.getBoundingClientRect()
            live.state = applyPointer(live.state, {
              kind,
              position: { x: event.clientX, y: event.clientY },
              size: { width, height },
            })
            loop.invalidate()
          },
          true,
        ),
      { discard: true },
    )

    const resizeObserver = yield* acquireObserver(
      () => new ResizeObserver(applyLayout),
    )
    resizeObserver.observe(canvas)

    const themeObserver = yield* acquireObserver(
      () =>
        new MutationObserver(() => {
          live.isDark = isDarkTheme()
          loop.invalidate()
        }),
    )
    themeObserver.observe(document.documentElement, {
      attributeFilter: ['class'],
    })

    yield* Option.match(parent, {
      onNone: () => Effect.void,
      onSome: element =>
        acquireObserver(
          () =>
            new MutationObserver(() => {
              live.labHoverTarget = readLabHover(parent)
              loop.invalidate()
            }),
        ).pipe(
          Effect.tap(observer =>
            Effect.sync(() =>
              observer.observe(element, {
                attributeFilter: [labInteractionAttribute],
              }),
            ),
          ),
        ),
    })

    const updateVisibility = (): void => {
      loop.setVisible(
        live.isIntersecting && document.visibilityState === 'visible',
      )
    }

    const intersectionObserver = yield* acquireObserver(
      () =>
        new IntersectionObserver(
          entries => {
            entries.forEach(({ isIntersecting }) => {
              live.isIntersecting = isIntersecting
            })
            updateVisibility()
          },
          { rootMargin: visibilityMargin },
        ),
    )
    intersectionObserver.observe(canvas)
    yield* acquireListener(document, 'visibilitychange', updateVisibility)

    applyLayout()
  })

const generation = (
  canvas: HTMLCanvasElement,
  gl: WebGL2RenderingContext,
): Effect.Effect<void> =>
  Effect.scoped(
    Effect.gen(function* () {
      markStatus(canvas, 'starting')
      const renderer = yield* acquireSeaRenderer(gl)
      yield* animate(canvas, renderer)
      return yield* Effect.never
    }),
  ).pipe(
    Effect.catch(() =>
      Effect.sync(() =>
        markStatus(canvas, gl.isContextLost() ? 'lost' : 'failed'),
      ),
    ),
  )

const acquireContextWithRetry = (canvas: HTMLCanvasElement) =>
  acquireSeaContext(canvas).pipe(
    Effect.tapError(() => Effect.sync(() => markStatus(canvas, 'retrying'))),
    Effect.retry({
      schedule: Schedule.spaced(contextRetrySpacing),
      times: contextRetryTimes,
    }),
  )

export const attachSeaFooter = (
  element: Element,
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    if (!(element instanceof HTMLCanvasElement)) {
      return
    }
    const canvas = element
    markStatus(canvas, 'starting')
    yield* waitForIdle
    const maybeGl = yield* Effect.option(acquireContextWithRetry(canvas))
    if (Option.isNone(maybeGl)) {
      markStatus(canvas, 'failed')
      return
    }
    const gl = maybeGl.value

    const generations = yield* FiberHandle.make()
    const runGeneration = yield* FiberHandle.runtime(generations)<never>()

    yield* acquireListener(canvas, 'webglcontextlost', event => {
      event.preventDefault()
      runGeneration(Effect.sync(() => markStatus(canvas, 'lost')))
    })
    yield* acquireListener(canvas, 'webglcontextrestored', () => {
      runGeneration(generation(canvas, gl))
    })

    runGeneration(generation(canvas, gl))
  })
