import { Option } from 'effect'
import { describe, expect, test } from 'vitest'

import { ProgressCommand } from './reading'

import {
  clampPercent,
  progressCommandOf,
  readingProgressOf,
} from '#ps/Site.Reading'

describe('clampPercent', () => {
  test('rounds halves up and keeps the result between 0 and 100', () => {
    expect(clampPercent(49.5)).toBe(50)
    expect(clampPercent(-3)).toBe(0)
    expect(clampPercent(100.4)).toBe(100)
  })
})

describe('readingProgressOf', () => {
  test('reads a document shorter than the viewport as unread', () => {
    const progress = readingProgressOf({
      scrollTop: 0,
      scrollHeight: 600,
      clientHeight: 800,
      rootTop: 0,
      headings: [{ id: 'intro', level: 2, top: 100 }],
    })

    expect(progress).toEqual({
      percent: 0,
      headings: [{ id: 'intro', level: 2, progress: 0 }],
    })
  })

  test('marks a heading read as it crosses the 35% line of the viewport, clamped at 100', () => {
    const progress = readingProgressOf({
      scrollTop: 200,
      scrollHeight: 2000,
      clientHeight: 1000,
      rootTop: 40,
      headings: [
        { id: 'under-the-line', level: 2, top: 550 },
        { id: 'far-below', level: 3, top: 5000 },
      ],
    })

    expect(progress.percent).toBe(20)
    expect(progress.headings).toEqual([
      { id: 'under-the-line', level: 2, progress: 36 },
      { id: 'far-below', level: 3, progress: 100 },
    ])
  })
})

describe('progressCommandOf', () => {
  test('maps the keys the rail answers to and ignores every other key', () => {
    expect(progressCommandOf('PageDown')).toEqual(
      Option.some(ProgressCommand.AdjustBy({ delta: 10 })),
    )
    expect(progressCommandOf('End')).toEqual(
      Option.some(ProgressCommand.SelectAt({ percent: 100 })),
    )
    expect(progressCommandOf('Enter')).toEqual(Option.none())
    expect(progressCommandOf('constructor')).toEqual(Option.none())
  })
})
