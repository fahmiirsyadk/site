import { Effect, FiberHandle, Option, Schedule, type Scope } from 'effect'

import {
  hollowMarkClass,
  hollowMeshPath,
  labInteractionHovered,
  labInteractionKey,
} from '../config'
import {
  type FrameOutcome,
  acquireFrameLoop,
  acquireListener,
  acquireObserver,
  waitForIdle,
} from '../dither/browser'
import { reducedMotionQuery } from '../dither/contract'
import { decodeHollowMesh } from './mesh'
import {
  type HollowState,
  type HollowUniforms,
  type PointerKind,
  type RasterLayout,
  applyPointer,
  hollowFrame,
  initialHollowState,
  isSameUniforms,
  rasterLayout,
} from './simulation'
import {
  type HollowRenderer,
  acquireHollowContext,
  acquireHollowRenderer,
} from './webgl'

export const hollowStateAttribute = 'data-hollow'
export const hollowDraggingAttribute = 'data-dragging'
export const moonTexturePath = '/assets/images/lroc-color-1k.webp'

const isHollowStarting = (canvas: Element): boolean =>
  canvas.getAttribute(hollowStateAttribute) === 'starting'

export const waitForHollowSetup = Effect.callback<void>(resume => {
  const canvas = document.querySelector(`.${hollowMarkClass}`)
  if (canvas === null || !isHollowStarting(canvas)) {
    resume(Effect.void)
    return
  }
  const observer = new MutationObserver(() => {
    if (!isHollowStarting(canvas)) {
      observer.disconnect()
      resume(Effect.void)
    }
  })
  observer.observe(canvas, { attributeFilter: [hollowStateAttribute] })
  return Effect.sync(() => observer.disconnect())
})

export type HollowStatus = 'starting' | 'retrying' | 'ready' | 'lost' | 'failed'

const markStatus = (canvas: HTMLCanvasElement, status: HollowStatus): void => {
  canvas.setAttribute(hollowStateAttribute, status)
}

const labInteractionAttribute = `data-${labInteractionKey}`
const visibilityMargin = '120px'
const contextRetrySpacing = '500 millis'
const contextRetryTimes = 40

const readLabHover = (canvas: HTMLCanvasElement): number =>
  canvas.getAttribute(labInteractionAttribute) === labInteractionHovered ? 1 : 0

type HollowLive = {
  state: HollowState
  maybeLayout: Option.Option<RasterLayout>
  maybePrevious: Option.Option<HollowUniforms>
  labHoverTarget: number
  isIntersecting: boolean
  hasDrawn: boolean
}

const pointerKinds: ReadonlyArray<readonly [string, PointerKind]> = [
  ['pointerdown', 'Down'],
  ['pointermove', 'Move'],
  ['pointerup', 'Up'],
  ['pointercancel', 'Up'],
]

const isMoonLoaded = (moon: HTMLImageElement): boolean =>
  moon.complete && moon.naturalWidth > 0

const animate = (
  canvas: HTMLCanvasElement,
  renderer: HollowRenderer,
  moon: HTMLImageElement,
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    const startedAt = performance.now()
    const reduceMotion = window.matchMedia(reducedMotionQuery).matches
    const live: HollowLive = {
      state: initialHollowState(startedAt),
      maybeLayout: Option.none(),
      maybePrevious: Option.none(),
      labHoverTarget: readLabHover(canvas),
      isIntersecting: false,
      hasDrawn: false,
    }

    const draw = (layout: RasterLayout, timestamp: number): void => {
      const frame = hollowFrame(live.state, {
        timestamp,
        startedAt,
        reduceMotion,
        labHoverTarget: live.labHoverTarget,
        canvasWidth: layout.canvasWidth,
        canvasHeight: layout.canvasHeight,
      })
      live.state = frame.state
      const isUnchanged = Option.exists(live.maybePrevious, previous =>
        isSameUniforms(previous, frame.uniforms),
      )
      if (isUnchanged) {
        return
      }
      renderer.draw(frame.uniforms)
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

    const redraw = (): void => {
      live.maybePrevious = Option.none()
      loop.invalidate()
    }

    const uploadMoon = (): void => {
      renderer.uploadMoon(moon)
      redraw()
    }

    const applyLayout = (): void => {
      const { width, height } = canvas.getBoundingClientRect()
      if (width < 1 || height < 1) {
        return
      }
      const layout = rasterLayout({ width, height }, window.devicePixelRatio)
      live.maybeLayout = Option.some(layout)
      canvas.width = layout.canvasWidth
      canvas.height = layout.canvasHeight
      renderer.resize(layout)
      redraw()
    }

    yield* acquireListener(moon, 'load', uploadMoon)
    if (isMoonLoaded(moon)) {
      uploadMoon()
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
            live.state = applyPointer(live.state, {
              kind,
              x: event.clientX,
              now: performance.now(),
              width: canvas.getBoundingClientRect().width,
            })
            if (kind !== 'Move') {
              canvas.setAttribute(
                hollowDraggingAttribute,
                String(live.state.isDragging),
              )
            }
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

    const hoverObserver = yield* acquireObserver(
      () =>
        new MutationObserver(() => {
          live.labHoverTarget = readLabHover(canvas)
          loop.invalidate()
        }),
    )
    hoverObserver.observe(canvas, {
      attributeFilter: [labInteractionAttribute],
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
  vertices: Float32Array,
  moon: HTMLImageElement,
): Effect.Effect<void> =>
  Effect.scoped(
    Effect.gen(function* () {
      markStatus(canvas, 'starting')
      const renderer = yield* acquireHollowRenderer(gl, vertices)
      yield* animate(canvas, renderer, moon)
      return yield* Effect.never
    }),
  ).pipe(
    Effect.catch(() =>
      Effect.sync(() =>
        markStatus(canvas, gl.isContextLost() ? 'lost' : 'failed'),
      ),
    ),
  )

const loadMesh = Effect.tryPromise(async signal => {
  const response = await fetch(hollowMeshPath, { signal })
  if (!response.ok) {
    throw new Error(`hollow mesh responded ${response.status}`)
  }
  return new Uint8Array(await response.arrayBuffer())
}).pipe(Effect.map(decodeHollowMesh), Effect.option, Effect.map(Option.flatten))

const acquireMoon = Effect.acquireRelease(
  Effect.sync(() => {
    const image = new Image()
    image.decoding = 'async'
    image.src = moonTexturePath
    return image
  }),
  image => Effect.sync(() => image.removeAttribute('src')),
)

const acquireContextWithRetry = (canvas: HTMLCanvasElement) =>
  acquireHollowContext(canvas).pipe(
    Effect.tapError(() => Effect.sync(() => markStatus(canvas, 'retrying'))),
    Effect.retry({
      schedule: Schedule.spaced(contextRetrySpacing),
      times: contextRetryTimes,
    }),
  )

export const attachHollowMark = (
  element: Element,
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    if (!(element instanceof HTMLCanvasElement)) {
      return
    }
    const canvas = element
    markStatus(canvas, 'starting')
    yield* waitForIdle
    const moon = yield* acquireMoon
    const maybeVertices = yield* loadMesh
    if (Option.isNone(maybeVertices)) {
      markStatus(canvas, 'failed')
      return
    }
    const vertices = maybeVertices.value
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
      runGeneration(generation(canvas, gl, vertices, moon))
    })

    runGeneration(generation(canvas, gl, vertices, moon))
  })
