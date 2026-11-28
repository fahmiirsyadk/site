import type { Crop, DitherGrid } from '../../../src/dither/layout'

export const documentElement: Element = document.documentElement

export const removeAttribute =
  (name: string) => (element: Element) => (): void => {
    element.removeAttribute(name)
  }

export const computedProperty =
  (name: string) => (element: Element) => (): string =>
    getComputedStyle(element).getPropertyValue(name)

export const findCanvas =
  (selector: string) => (element: Element) => (): HTMLCanvasElement | null => {
    const found = element.querySelector(selector)
    return found instanceof HTMLCanvasElement ? found : null
  }

export const findImage =
  (selector: string) => (element: Element) => (): HTMLImageElement | null => {
    const found = element.querySelector(selector)
    return found instanceof HTMLImageElement ? found : null
  }

export const context2d =
  (canvas: HTMLCanvasElement) => (): CanvasRenderingContext2D | null =>
    canvas.getContext('2d')

export const imageNaturalSize =
  (image: HTMLImageElement) =>
  (): { readonly width: number; readonly height: number } => ({
    width: image.naturalWidth,
    height: image.naturalHeight,
  })

export const imageReady = (image: HTMLImageElement) => (): boolean =>
  image.complete && image.naturalWidth > 0

export const imageFailed = (image: HTMLImageElement) => (): boolean =>
  image.complete && image.naturalWidth === 0

export const createBitmap =
  (image: HTMLImageElement) =>
  (crop: Crop) =>
  (grid: DitherGrid) =>
  (): Promise<ImageBitmap> =>
    createImageBitmap(image, crop.x, crop.y, crop.width, crop.height, {
      resizeWidth: grid.columns,
      resizeHeight: grid.rows,
      resizeQuality: 'high',
      premultiplyAlpha: 'none',
    })

export const closeBitmap = (bitmap: ImageBitmap) => (): void => {
  bitmap.close()
}
