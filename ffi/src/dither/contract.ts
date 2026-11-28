const ditheredImageAttribute = 'data-dithered-image'
const ditheredSourceAttribute = 'data-dithered-source'
const ditheredCanvasAttribute = 'data-dithered-canvas'

export const ditheredImageSelector = `[${ditheredImageAttribute}]`
export const ditheredSourceSelector = `img[${ditheredSourceAttribute}]`
export const ditheredCanvasSelector = `canvas[${ditheredCanvasAttribute}]`

export const initializedAttribute = 'data-dither-initialized'
export const readyAttribute = 'data-dither-ready'
export const fallbackAttribute = 'data-dither-fallback'

export const contentScrollSelector = '#content-scroll'

export const reducedMotionQuery = '(prefers-reduced-motion: reduce)'
export const inkProperty = '--dither-ink'
