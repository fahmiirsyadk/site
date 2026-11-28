import { Effect, type Scope, Stream } from 'effect'

export const afterPaint: Effect.Effect<void> = Effect.callback<void>(resume => {
  let second = 0
  const first = requestAnimationFrame(() => {
    second = requestAnimationFrame(() => {
      resume(Effect.void)
    })
  })
  return Effect.sync(() => {
    cancelAnimationFrame(first)
    cancelAnimationFrame(second)
  })
})

export const whenConnected = (node: Node): Effect.Effect<void> =>
  Effect.suspend(() =>
    node.isConnected
      ? Effect.void
      : afterPaint.pipe(Effect.andThen(whenConnected(node))),
  )

export const attachedStream = <N extends Node>(
  node: N,
  attach: (node: N) => Effect.Effect<void, never, Scope.Scope>,
): Stream.Stream<never> =>
  Stream.callback<never>(() =>
    whenConnected(node).pipe(Effect.andThen(attach(node))),
  )
