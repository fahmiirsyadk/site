import { Option } from 'effect'
import { describe, expect, test } from 'vitest'

import {
  coverCrop,
  ditherGrid,
  fallbackInk,
  inkFromProperty,
  parseInk,
  revealProgress,
  shouldDrawFrame,
} from '#ps/Site.Dither.Layout'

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
  const box = { width: 101.4, height: 50, devicePixelRatio: 1 }

  test('gives every device pixel a dot, as the canvas of the live site does', () => {
    expect(ditherGrid(box)).toEqual({
      columns: 101,
      rows: 50,
      cssWidth: 101,
      cssHeight: 50,
    })
  })

  test('keeps the pixel ratio between one and two', () => {
    expect(ditherGrid({ ...box, devicePixelRatio: 0.5 }).columns).toBe(101)
    expect(ditherGrid({ ...box, devicePixelRatio: 3 }).columns).toBe(203)
  })
})

describe('shouldDrawFrame', () => {
  test('waits 50 ms after the previous frame, except under reduced motion', () => {
    expect(shouldDrawFrame(false, 1049, 1000)).toBe(false)
    expect(shouldDrawFrame(false, 1050, 1000)).toBe(true)
    expect(shouldDrawFrame(true, 1001, 1000)).toBe(true)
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
    expect(revealProgress(Option.some(1000), 1450)).toBe(0.5)
    expect(revealProgress(Option.some(1000), 9000)).toBe(1)
  })
})
