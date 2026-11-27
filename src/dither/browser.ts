import { Effect, Option } from 'effect'

export const acquireListener = (
  target: EventTarget,
  type: string,
  listener: EventListener,
  options?: boolean | AddEventListenerOptions,
) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      target.addEventListener(type, listener, options)
    }),
    () =>
      Effect.sync(() => {
        target.removeEventListener(type, listener, options)
      }),
  )

export const acquireObserver = <Observer extends { disconnect(): void }>(
  create: () => Observer,
) =>
  Effect.acquireRelease(Effect.sync(create), observer =>
    Effect.sync(() => {
      observer.disconnect()
    }),
  )

const idleDeadlineMilliseconds = 250

export const waitForIdle = Effect.callback<void>(resume => {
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

export type FrameOutcome = 'Continue' | 'Settled'

export type FrameLoop = Readonly<{
  invalidate: () => void
  setVisible: (visible: boolean) => void
  dispose: () => void
}>

const makeFrameLoop = (
  draw: (timestamp: number) => FrameOutcome,
): FrameLoop => {
  const state: {
    alive: boolean
    visible: boolean
    maybePending: Option.Option<number>
  } = { alive: true, visible: false, maybePending: Option.none() }

  const cancel = (): void => {
    Option.match(state.maybePending, {
      onNone: () => undefined,
      onSome: handle => window.cancelAnimationFrame(handle),
    })
    state.maybePending = Option.none()
  }

  const tick = (timestamp: number): void => {
    state.maybePending = Option.none()
    if (state.alive && state.visible) {
      if (draw(timestamp) === 'Continue') {
        invalidate()
      }
    }
  }

  const invalidate = (): void => {
    if (state.alive && state.visible && Option.isNone(state.maybePending)) {
      state.maybePending = Option.some(window.requestAnimationFrame(tick))
    }
  }

  return {
    invalidate,
    setVisible: visible => {
      state.visible = visible
      if (visible) {
        invalidate()
      } else {
        cancel()
      }
    },
    dispose: () => {
      state.alive = false
      state.visible = false
      cancel()
    },
  }
}

export const acquireFrameLoop = (draw: (timestamp: number) => FrameOutcome) =>
  Effect.acquireRelease(
    Effect.sync(() => makeFrameLoop(draw)),
    loop =>
      Effect.sync(() => {
        loop.dispose()
      }),
  )
