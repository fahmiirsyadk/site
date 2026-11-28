export const hasRootClass = (name: string) => (): boolean =>
  document.documentElement.classList.contains(name)

export const documentElement = (): Element => document.documentElement

export const parentElementImpl = (element: Element) => (): Element | null =>
  element.parentElement

export const pointerOf = (
  event: Event,
): {
  readonly pointerId: number
  readonly clientX: number
  readonly clientY: number
} | null =>
  event instanceof PointerEvent
    ? {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
      }
    : null

export const capturePointer =
  (pointerId: number) => (element: Element) => (): void => {
    element.setPointerCapture(pointerId)
  }

export const setCanvasSize =
  (layout: { readonly canvasWidth: number; readonly canvasHeight: number }) =>
  (canvas: HTMLCanvasElement) =>
  (): void => {
    canvas.width = layout.canvasWidth
    canvas.height = layout.canvasHeight
  }

export const isContextLost = (gl: WebGL2RenderingContext) => (): boolean =>
  gl.isContextLost()
