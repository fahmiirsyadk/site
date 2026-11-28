import { Effect, type Scope, Stream } from 'effect'

// Selesai setelah browser menggambar frame berikutnya: dua requestAnimationFrame,
// karena callback pertama jalan sebelum paint.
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

// Selesai saat node sudah ada di dokumen. Mount pada child yang baru dibuat
// bisa jalan sebelum node-nya disisipkan, jadi pekerjaan yang mengukur node
// atau mencari leluhurnya menunggu ini dulu.
export const whenConnected = (node: Node): Effect.Effect<void> =>
  Effect.suspend(() =>
    node.isConnected
      ? Effect.void
      : afterPaint.pipe(Effect.andThen(whenConnected(node))),
  )

// Stream untuk Mount.makeStream yang tidak melapor apa pun: menjalankan
// `attach` setelah node terhubung, dan scope-nya hidup selama elemennya.
export const attachedStream = <N extends Node>(
  node: N,
  attach: (node: N) => Effect.Effect<void, never, Scope.Scope>,
): Stream.Stream<never> =>
  Stream.callback<never>(() =>
    whenConnected(node).pipe(Effect.andThen(attach(node))),
  )
