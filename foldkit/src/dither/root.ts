import { Effect, FiberHandle, Option, type Scope } from 'effect'

import {
  type FrameOutcome,
  acquireFrameLoop,
  acquireListener,
  acquireObserver,
} from './browser'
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
  type DitherGrid,
  type Ink,
  coverCrop,
  ditherGrid,
  inkFromProperty,
  isSameGrid,
  revealProgress,
  shouldDrawFrame,
} from './layout'
import { type DitherRenderer } from './webgl'

export type DitheredRoot = Readonly<{
  setVisible: (visible: boolean) => void
}>

type RootState = {
  maybeGrid: Option.Option<DitherGrid>
  maybeUploadedGrid: Option.Option<DitherGrid>
  maybeRevealStart: Option.Option<number>
  maybeLastFrame: Option.Option<number>
  isForced: boolean
  ink: Ink
  hasFailed: boolean
}

const inertRoot: DitheredRoot = { setVisible: () => undefined }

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

const showSource = (element: HTMLElement): void => {
  element.removeAttribute(readyAttribute)
  element.setAttribute(fallbackAttribute, 'true')
}

const showCanvas = (element: HTMLElement): void => {
  if (element.hasAttribute(fallbackAttribute)) {
    element.removeAttribute(fallbackAttribute)
  }
  if (!element.hasAttribute(readyAttribute)) {
    element.setAttribute(readyAttribute, 'true')
  }
}

const measureGrid = (element: HTMLElement): Option.Option<DitherGrid> => {
  const { width, height } = element.getBoundingClientRect()
  return width > 0 && height > 0
    ? Option.some(
        ditherGrid({
          width,
          height,
          devicePixelRatio: window.devicePixelRatio,
        }),
      )
    : Option.none()
}

const readInk = (element: HTMLElement): Ink =>
  inkFromProperty(getComputedStyle(element).getPropertyValue(inkProperty))

const acquireBitmap = (image: HTMLImageElement, grid: DitherGrid) => {
  const crop = coverCrop(
    { width: image.naturalWidth, height: image.naturalHeight },
    grid,
  )
  return Effect.acquireRelease(
    Effect.tryPromise(() =>
      createImageBitmap(image, crop.x, crop.y, crop.width, crop.height, {
        resizeWidth: grid.columns,
        resizeHeight: grid.rows,
        resizeQuality: 'high',
        premultiplyAlpha: 'none',
      }),
    ),
    bitmap => Effect.sync(() => bitmap.close()),
  )
}

export const acquireDitheredRoot = (
  element: HTMLElement,
  maybeRenderer: Option.Option<DitherRenderer>,
): Effect.Effect<DitheredRoot, never, Scope.Scope> =>
  Effect.gen(function* () {
    yield* acquireMarker(element)

    const canvas = element.querySelector(ditheredCanvasSelector)
    const image = element.querySelector(ditheredSourceSelector)
    const target =
      canvas instanceof HTMLCanvasElement ? canvas.getContext('2d') : null
    if (
      Option.isNone(maybeRenderer) ||
      target === null ||
      !(image instanceof HTMLImageElement)
    ) {
      showSource(element)
      return inertRoot
    }
    const renderer = maybeRenderer.value
    const maybeTexture = yield* Effect.option(renderer.acquireTexture)
    if (Option.isNone(maybeTexture)) {
      showSource(element)
      return inertRoot
    }
    const texture = maybeTexture.value

    const reduceMotion = window.matchMedia(reducedMotionQuery).matches
    const state: RootState = {
      maybeGrid: Option.none(),
      maybeUploadedGrid: Option.none(),
      maybeRevealStart: Option.none(),
      maybeLastFrame: Option.none(),
      isForced: false,
      ink: readInk(element),
      hasFailed: false,
    }

    const fail = (): void => {
      state.hasFailed = true
      showSource(element)
    }

    const draw = (grid: DitherGrid, timestamp: number): FrameOutcome => {
      const isUploaded = Option.isSome(state.maybeUploadedGrid)
      if (isUploaded && Option.isNone(state.maybeRevealStart)) {
        state.maybeRevealStart = Option.some(timestamp)
      }
      const reveal =
        isUploaded && reduceMotion
          ? 1
          : revealProgress(state.maybeRevealStart, timestamp)
      renderer.draw(target, {
        grid,
        texture,
        time: reduceMotion ? 0 : timestamp / 1000,
        reveal,
        ink: state.ink,
      })
      showCanvas(element)
      state.maybeLastFrame = Option.some(timestamp)
      state.isForced = false
      return reduceMotion ? 'Settled' : 'Continue'
    }

    const loop = yield* acquireFrameLoop(timestamp => {
      if (state.hasFailed) {
        return 'Settled'
      }
      if (renderer.isLost()) {
        showSource(element)
        return 'Settled'
      }
      const isDue =
        state.isForced ||
        shouldDrawFrame(
          reduceMotion,
          timestamp,
          Option.getOrElse(state.maybeLastFrame, () => -Infinity),
        )
      return Option.match(
        Option.orElse(state.maybeUploadedGrid, () => state.maybeGrid),
        {
          onNone: (): FrameOutcome => 'Settled',
          onSome: grid => (isDue ? draw(grid, timestamp) : 'Continue'),
        },
      )
    })

    const redrawNow = (): void => {
      state.isForced = true
      loop.invalidate()
    }

    const uploading = yield* FiberHandle.make()
    const runUpload = yield* FiberHandle.runtime(uploading)<never>()

    const upload = (grid: DitherGrid) =>
      Effect.scoped(
        acquireBitmap(image, grid).pipe(
          Effect.flatMap(bitmap =>
            Effect.try(() => renderer.upload(texture, bitmap)),
          ),
        ),
      ).pipe(
        Effect.match({
          onFailure: fail,
          onSuccess: () => {
            state.maybeUploadedGrid = Option.some(grid)
            redrawNow()
          },
        }),
      )

    const prepare = (): void => {
      if (image.complete && image.naturalWidth > 0) {
        Option.map(state.maybeGrid, grid => runUpload(upload(grid)))
      }
    }

    const resize = (): void => {
      const maybeGrid = measureGrid(element)
      const isUnchanged = Option.makeEquivalence(isSameGrid)(
        state.maybeGrid,
        maybeGrid,
      )
      if (isUnchanged) {
        return
      }
      state.maybeGrid = maybeGrid
      redrawNow()
      prepare()
    }

    yield* acquireListener(image, 'load', () => {
      state.hasFailed = false
      state.maybeGrid = measureGrid(element)
      prepare()
    })
    yield* acquireListener(image, 'error', fail)

    const resizeObserver = yield* acquireObserver(
      () => new ResizeObserver(resize),
    )
    resizeObserver.observe(element)

    const themeObserver = yield* acquireObserver(
      () =>
        new MutationObserver(() => {
          state.ink = readInk(element)
          redrawNow()
        }),
    )
    themeObserver.observe(document.documentElement, {
      attributeFilter: ['class'],
    })

    const hasFailedAlready = image.complete && image.naturalWidth === 0
    if (hasFailedAlready) {
      fail()
    }
    resize()

    return {
      setVisible: visible => {
        if (visible) {
          state.isForced = true
        }
        loop.setVisible(visible)
      },
    }
  })
