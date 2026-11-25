import { Effect, Exit, Option, Scope } from 'effect'

import { acquireFrameLoop, acquireListener, acquireObserver } from './browser'
import {
  ditheredCanvasSelector,
  ditheredSourceSelector,
  fallbackAttribute,
  initializedAttribute,
  inkProperty,
  readyAttribute,
  reducedMotionQuery,
} from './contract'
import {
  type Ink,
  ditherLayout,
  fallbackInk,
  inkFromProperty,
  revealProgress,
  shouldDrawFrame,
} from './layout'
import {
  type DitherPipeline,
  acquireDitherPipeline,
  applyLayout,
  drawFrame,
  uploadImage,
} from './webgl'

export type DitheredRoot = Readonly<{
  element: HTMLElement
  hasUploadPending: () => boolean
  upload: () => void
  setVisible: (visible: boolean) => void
}>

type Generation = Readonly<{
  scope: Scope.Closeable
  pipeline: DitherPipeline
}>

type RootState = {
  lastFrame: number
  revealStart: Option.Option<number>
  uploadPending: boolean
  uploaded: boolean
  visible: boolean
  ready: boolean
  lost: boolean
}

const inertRoot = (element: HTMLElement): DitheredRoot => ({
  element,
  hasUploadPending: () => false,
  upload: () => undefined,
  setVisible: () => undefined,
})

const prefersReducedMotion = (): boolean =>
  window.matchMedia(reducedMotionQuery).matches

const acquireMarker = (element: HTMLElement) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      element.setAttribute(initializedAttribute, 'true')
    }),
    () =>
      Effect.sync(() => {
        element.removeAttribute(initializedAttribute)
        element.removeAttribute(readyAttribute)
        element.removeAttribute(fallbackAttribute)
      }),
  )

const openGeneration = (
  canvas: HTMLCanvasElement,
  rootScope: Scope.Scope,
): Option.Option<Generation> => {
  const scope = Scope.forkUnsafe(rootScope)
  const exit = Effect.runSync(
    Effect.exit(Scope.provide(acquireDitherPipeline(canvas), scope)),
  )
  if (Exit.isSuccess(exit)) {
    return Option.some({ scope, pipeline: exit.value })
  }
  Effect.runSync(Scope.close(scope, Exit.void))
  return Option.none()
}

export const acquireDitheredRoot = (
  element: HTMLElement,
  requestWork: () => void,
): Effect.Effect<DitheredRoot, never, Scope.Scope> =>
  Effect.gen(function* () {
    const rootScope = yield* Scope.Scope
    yield* acquireMarker(element)

    const canvas = element.querySelector(ditheredCanvasSelector)
    const image = element.querySelector(ditheredSourceSelector)
    if (
      !(canvas instanceof HTMLCanvasElement) ||
      !(image instanceof HTMLImageElement)
    ) {
      element.setAttribute(fallbackAttribute, 'true')
      return inertRoot(element)
    }

    const generation: { current: Option.Option<Generation> } = {
      current: openGeneration(canvas, rootScope),
    }
    if (Option.isNone(generation.current)) {
      element.setAttribute(fallbackAttribute, 'true')
      return inertRoot(element)
    }

    const reduceMotion = prefersReducedMotion()
    const state: RootState = {
      lastFrame: 0,
      revealStart: Option.none(),
      uploadPending: false,
      uploaded: false,
      visible: false,
      ready: false,
      lost: false,
    }
    const ink: { current: Ink } = { current: fallbackInk }

    const loop = yield* acquireFrameLoop(!reduceMotion, timestamp =>
      renderAt(timestamp),
    )

    const withPipeline = (run: (pipeline: DitherPipeline) => void): void => {
      Option.match(generation.current, {
        onNone: () => undefined,
        onSome: ({ pipeline }) => run(pipeline),
      })
    }

    const closeGeneration = (): void => {
      Option.match(generation.current, {
        onNone: () => undefined,
        onSome: ({ scope }) => {
          generation.current = Option.none()
          Effect.runSync(Scope.close(scope, Exit.void))
        },
      })
    }

    const refreshInk = (): void => {
      ink.current = inkFromProperty(
        getComputedStyle(element).getPropertyValue(inkProperty),
      )
    }

    const markReady = (): void => {
      if (!state.ready) {
        state.ready = true
        element.setAttribute(readyAttribute, 'true')
      }
    }

    const drawAt = (pipeline: DitherPipeline, timestamp: number): void => {
      drawFrame(
        pipeline,
        reduceMotion ? 0 : timestamp / 1000,
        revealProgress(
          { uploaded: state.uploaded, revealStart: state.revealStart },
          reduceMotion,
          timestamp,
        ),
        ink.current,
      )
    }

    const resize = (): void => {
      const rect = element.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) {
        return
      }
      withPipeline(pipeline => {
        applyLayout(
          pipeline,
          ditherLayout({
            width: rect.width,
            height: rect.height,
            devicePixelRatio: window.devicePixelRatio,
            sourceWidth:
              image.naturalWidth > 0 ? image.naturalWidth : rect.width,
            sourceHeight:
              image.naturalHeight > 0 ? image.naturalHeight : rect.height,
          }),
        )
      })
    }

    const redrawNow = (): void => {
      const rect = element.getBoundingClientRect()
      if (state.lost || rect.width <= 0 || rect.height <= 0) {
        return
      }
      const timestamp = performance.now()
      state.revealStart =
        Option.isNone(state.revealStart) && state.uploaded && state.visible
          ? Option.some(timestamp)
          : state.revealStart
      state.lastFrame = timestamp
      withPipeline(pipeline => {
        drawAt(pipeline, timestamp)
        markReady()
      })
    }

    const renderAt = (timestamp: number): void => {
      if (
        state.lost ||
        !state.ready ||
        !shouldDrawFrame(reduceMotion, timestamp, state.lastFrame)
      ) {
        return
      }
      state.lastFrame = timestamp
      withPipeline(pipeline => drawAt(pipeline, timestamp))
    }

    const queueImage = (): void => {
      state.uploadPending = true
      requestWork()
    }

    const upload = (): void => {
      if (!state.uploadPending) {
        return
      }
      state.uploadPending = false
      if (
        state.lost ||
        !element.isConnected ||
        image.naturalWidth <= 0 ||
        image.naturalHeight <= 0
      ) {
        return
      }
      if (element.getBoundingClientRect().height === 0) {
        element.style.aspectRatio = `${image.naturalWidth} / ${image.naturalHeight}`
      }
      canvas.style.aspectRatio = `${image.naturalWidth} / ${image.naturalHeight}`
      withPipeline(pipeline => {
        uploadImage(pipeline, image)
        state.uploaded = true
      })
      resize()
      redrawNow()
      if (!reduceMotion) {
        loop.invalidate()
      }
    }

    const setVisible = (visible: boolean): void => {
      if (state.visible === visible) {
        return
      }
      state.visible = visible
      loop.setVisible(visible)
      if (visible) {
        redrawNow()
      }
    }

    const loseContext = (event: Event): void => {
      if (state.lost) {
        return
      }
      event.preventDefault()
      state.lost = true
      state.lastFrame = 0
      state.revealStart = Option.none()
      state.uploaded = false
      state.ready = false
      loop.cancel()
      closeGeneration()
      element.removeAttribute(readyAttribute)
      element.setAttribute(fallbackAttribute, 'true')
    }

    const restoreContext = (): void => {
      if (!state.lost) {
        return
      }
      Option.match(openGeneration(canvas, rootScope), {
        onNone: () => undefined,
        onSome: opened => {
          generation.current = Option.some(opened)
          state.lost = false
          state.lastFrame = 0
          state.uploaded = false
          element.removeAttribute(fallbackAttribute)
          refreshInk()
          if (image.complete) {
            queueImage()
          }
        },
      })
    }

    yield* acquireListener(image, 'load', () => queueImage())
    yield* acquireListener(canvas, 'webglcontextlost', loseContext)
    yield* acquireListener(canvas, 'webglcontextrestored', restoreContext)

    const resizeObserver = yield* acquireObserver(
      () =>
        new ResizeObserver(() => {
          resize()
          redrawNow()
        }),
    )
    resizeObserver.observe(element)

    const themeObserver = yield* acquireObserver(
      () =>
        new MutationObserver(() => {
          refreshInk()
          renderAt(performance.now())
        }),
    )
    themeObserver.observe(document.documentElement, { attributes: true })

    refreshInk()
    resize()
    redrawNow()
    if (!reduceMotion) {
      loop.invalidate()
    }
    if (image.complete) {
      queueImage()
    }

    return {
      element,
      hasUploadPending: () => state.uploadPending,
      upload,
      setVisible,
    }
  })
