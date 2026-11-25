import { Option } from 'effect'
import { describe, expect, test } from 'vitest'

import {
  ditherLayout,
  fallbackInk,
  inkFromProperty,
  isOnScreen,
  isWithinReach,
  parseInk,
  revealProgress,
  shouldDrawFrame,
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

describe('ditherLayout', () => {
  const square = {
    width: 100,
    height: 100,
    devicePixelRatio: 1,
    sourceWidth: 100,
    sourceHeight: 100,
  }

  test('backs the canvas at the device ratio clamped to 1..2', () => {
    expect(ditherLayout({ ...square, devicePixelRatio: 1.5 }).canvasWidth).toBe(
      150,
    )
    expect(ditherLayout({ ...square, devicePixelRatio: 3 }).canvasWidth).toBe(
      200,
    )
    expect(ditherLayout({ ...square, devicePixelRatio: 0.5 }).canvasWidth).toBe(
      100,
    )
  })

  test('rounds css sizes half to even', () => {
    const layout = ditherLayout({ ...square, width: 10.5, height: 11.5 })
    expect([layout.cssWidth, layout.cssHeight]).toEqual([10, 12])
  })

  test('keeps the full texture when the source matches the canvas ratio', () => {
    expect(ditherLayout(square).textureCoordinates).toEqual([
      0, 0, 1, 0, 0, 1, 1, 1,
    ])
  })

  test('crops a wider source center-out on the horizontal axis', () => {
    const layout = ditherLayout({ ...square, sourceWidth: 200 })
    expect(layout.textureCoordinates).toEqual([
      0.25, 0, 0.75, 0, 0.25, 1, 0.75, 1,
    ])
  })

  test('crops a taller source center-out on the vertical axis', () => {
    const layout = ditherLayout({ ...square, sourceHeight: 200 })
    expect(layout.textureCoordinates).toEqual([
      0, 0.25, 1, 0.25, 0, 0.75, 1, 0.75,
    ])
  })
})

describe('shouldDrawFrame', () => {
  test('gates frames to 50ms apart unless reduced motion draws every scheduled frame', () => {
    expect(shouldDrawFrame(false, 49.9, 0)).toBe(false)
    expect(shouldDrawFrame(false, 50, 0)).toBe(true)
    expect(shouldDrawFrame(true, 1, 0)).toBe(true)
  })
})

describe('revealProgress', () => {
  test('stays at zero until the image is uploaded, then ramps over 900ms', () => {
    const started = Option.some(1000)
    expect(
      revealProgress({ uploaded: false, revealStart: started }, false, 1450),
    ).toBe(0)
    expect(
      revealProgress(
        { uploaded: true, revealStart: Option.none() },
        false,
        1450,
      ),
    ).toBe(0)
    expect(
      revealProgress({ uploaded: true, revealStart: started }, false, 1450),
    ).toBe(0.5)
    expect(
      revealProgress({ uploaded: true, revealStart: started }, false, 3000),
    ).toBe(1)
  })

  test('is fully revealed at upload under reduced motion', () => {
    expect(
      revealProgress({ uploaded: true, revealStart: Option.none() }, true, 0),
    ).toBe(1)
  })
})

describe('reach and visibility', () => {
  const container = { top: 0, bottom: 800 }

  test('reaches one container height beyond the visible box', () => {
    expect(isWithinReach(container, { top: 1599, bottom: 1700 })).toBe(true)
    expect(isWithinReach(container, { top: 1600, bottom: 1700 })).toBe(false)
    expect(isWithinReach(container, { top: -900, bottom: -801 })).toBe(false)
    expect(isWithinReach(container, { top: -900, bottom: -799 })).toBe(true)
  })

  test('counts a root on screen only when it overlaps the box', () => {
    expect(isOnScreen(container, { top: 799, bottom: 900 })).toBe(true)
    expect(isOnScreen(container, { top: 800, bottom: 900 })).toBe(false)
    expect(isOnScreen(container, { top: -100, bottom: 0 })).toBe(false)
  })
})
