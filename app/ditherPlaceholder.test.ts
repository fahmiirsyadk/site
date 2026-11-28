import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'

import { fallbackAttribute, readyAttribute } from '#ffi/dither/contract.ts'

const styles = readFileSync(join(process.cwd(), 'app/styles.css'), 'utf8')

const flat = styles.replace(/\s+/g, ' ')

const ruleFor = (selector: string): string => {
  const start = flat.indexOf(`${selector} {`)
  return start < 0 ? '' : flat.slice(start, flat.indexOf('}', start))
}

const placeholder = '.js .dithered-image::after'
const shownWhile =
  ".js .dithered-image:not([data-dither-ready='true']):not( [data-dither-fallback='true'] )::after"

describe('the dot-grid placeholder before the dither is ready', () => {
  test('is a dot grid in the dither ink laid over the image without taking pointer events', () => {
    const rule = ruleFor(placeholder)

    expect(rule).toContain('radial-gradient')
    expect(rule).toContain('var(--dither-ink)')
    expect(rule).toContain('pointer-events: none')
    expect(rule).toContain('opacity: 0;')
  })

  test('shows at 0.28 only until the dither is ready or has fallen back', () => {
    expect(ruleFor(shownWhile)).toContain('opacity: 0.28')
    expect(shownWhile).toContain(readyAttribute)
    expect(shownWhile).toContain(fallbackAttribute)
  })

  test('keeps the source image out of reach until the dither falls back', () => {
    const rule = ruleFor(
      ".js .dithered-image:not([data-dither-fallback='true']) .dithered-image-source",
    )

    expect(rule).toContain('opacity: 0')
    expect(rule).toContain('pointer-events: none')
  })
})
