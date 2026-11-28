import { Effect } from 'effect'

export const fetchBytes = (
  url: string,
): Effect.Effect<Uint8Array, { readonly _tag: 'FetchFailed' }> =>
  Effect.tryPromise({
    try: async signal => {
      const response = await fetch(url, { signal })
      if (!response.ok) {
        throw new Error(`${url} responded with ${response.status}`)
      }
      return new Uint8Array(await response.arrayBuffer())
    },
    catch: () => ({ _tag: 'FetchFailed' }) as const,
  })

export const createImage = (source: string) => (): HTMLImageElement => {
  const image = new Image()
  image.decoding = 'async'
  image.src = source
  return image
}

export const clearImageSource = (image: HTMLImageElement) => (): void => {
  image.removeAttribute('src')
}

export const isImageLoaded = (image: HTMLImageElement) => (): boolean =>
  image.complete && image.naturalWidth > 0

export const isContextLost = (gl: WebGL2RenderingContext) => (): boolean =>
  gl.isContextLost()

export const pointerOf = (
  event: Event,
): { readonly pointerId: number; readonly clientX: number } | null =>
  event instanceof PointerEvent
    ? { pointerId: event.pointerId, clientX: event.clientX }
    : null

export const capturePointer =
  (pointerId: number) => (canvas: HTMLCanvasElement) => (): void => {
    canvas.setPointerCapture(pointerId)
  }

export const setCanvasSize =
  (layout: { readonly canvasWidth: number; readonly canvasHeight: number }) =>
  (canvas: HTMLCanvasElement) =>
  (): void => {
    canvas.width = layout.canvasWidth
    canvas.height = layout.canvasHeight
  }
