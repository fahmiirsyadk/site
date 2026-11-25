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

export type FrameLoop = Readonly<{
  invalidate: () => void
  setVisible: (visible: boolean) => void
  cancel: () => void
  dispose: () => void
}>

const makeFrameLoop = (
  continuous: boolean,
  draw: (timestamp: number) => void,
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
      draw(timestamp)
      if (continuous) {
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
    cancel,
    dispose: () => {
      state.alive = false
      state.visible = false
      cancel()
    },
  }
}

export const acquireFrameLoop = (
  continuous: boolean,
  draw: (timestamp: number) => void,
) =>
  Effect.acquireRelease(
    Effect.sync(() => makeFrameLoop(continuous, draw)),
    loop =>
      Effect.sync(() => {
        loop.dispose()
      }),
  )
