import { Option } from 'effect'
import { describe, expect, test } from 'vitest'

import {
  coverCrop,
  ditherGrid,
  fallbackInk,
  inkFromProperty,
  parseInk,
  revealProgress,
} from './layout'

describe('parseInk', () => {
  test('reads hex colors with or without the hash, expanding the short form', () => {
    expect(parseInk('#ff4b26')).toEqual(
      Option.some({ red: 1, green: 75 / 255, blue: 38 / 255 }),
    )
    expect(parseInk('ff4b26')).toEqual(
      Option.some({ red: 1, green: 75 / 255, blue: 38 / 255 }),
    )
    expect(parseInk(' #f00 ')).toEqual(
      Option.some({ red: 1, green: 0, blue: 0 }),
    )
  })

  test('rejects anything that is not a plain hex color, so the caller falls back', () => {
    expect(parseInk('rgb(255, 75, 38)')).toEqual(Option.none())
    expect(parseInk('#ff4b2')).toEqual(Option.none())
    expect(parseInk('#ff4b2g')).toEqual(Option.none())
    expect(parseInk('')).toEqual(Option.none())
    expect(inkFromProperty('oklch(0.7 0.2 40)')).toEqual(fallbackInk)
  })
})

describe('ditherGrid', () => {
  const box = { width: 101, height: 50, devicePixelRatio: 1 }

  test('covers the whole box with dots, the last one hanging over', () => {
    expect(ditherGrid(box)).toEqual({
      columns: 51,
      rows: 25,
      cssWidth: 102,
      cssHeight: 50,
    })
  })

  test('makes every dot a whole number of device pixels', () => {
    const { columns, cssWidth } = ditherGrid({ ...box, devicePixelRatio: 1.25 })
    expect((cssWidth * 1.25) / columns).toBeCloseTo(2)
    expect(cssWidth).toBeGreaterThanOrEqual(box.width)
  })
})

describe('coverCrop', () => {
  const grid = { columns: 50, rows: 50, cssWidth: 100, cssHeight: 100 }

  test('keeps the middle of a wider source', () => {
    expect(coverCrop({ width: 200, height: 100 }, grid)).toEqual({
      x: 50,
      y: 0,
      width: 100,
      height: 100,
    })
  })

  test('keeps the middle of a taller source', () => {
    expect(coverCrop({ width: 100, height: 200 }, grid)).toEqual({
      x: 0,
      y: 50,
      width: 100,
      height: 100,
    })
  })
})

describe('revealProgress', () => {
  test('is zero before the reveal starts and stops at one', () => {
    expect(revealProgress(Option.none(), 5000)).toBe(0)
    expect(revealProgress(Option.some(1000), 1350)).toBe(0.5)
    expect(revealProgress(Option.some(1000), 9000)).toBe(1)
  })
})
