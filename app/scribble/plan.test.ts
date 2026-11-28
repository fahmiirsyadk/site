import { Array, Option } from 'effect'
import { describe, expect, test } from 'vitest'

import {
  scribbleKeyframes,
  scribbleVariantCount,
  selectScribble,
} from '#ps/Site.Scribble.Plan'

const indices = Array.range(0, scribbleVariantCount - 1)

describe('choosing a scribble', () => {
  test('the first choice is the drawn candidate', () => {
    indices.forEach(candidate => {
      expect(selectScribble(Option.none(), candidate)).toBe(candidate)
    })
  })

  test('never draws the same variant twice in a row', () => {
    indices.forEach(previous => {
      indices.forEach(candidate => {
        expect(selectScribble(Option.some(previous), candidate)).not.toBe(
          previous,
        )
      })
    })
  })

  test('always lands on a variant, whatever the candidate', () => {
    ;[-1, scribbleVariantCount, 7 * scribbleVariantCount + 1].forEach(
      candidate => {
        const index = selectScribble(Option.some(0), candidate)
        expect(index).toBeGreaterThanOrEqual(0)
        expect(index).toBeLessThan(scribbleVariantCount)
      },
    )
  })
})

describe('one scribble cycle', () => {
  test('starts undrawn, is fully drawn from 24% to 68%, then draws itself away', () => {
    expect(scribbleKeyframes(120)).toEqual([
      { strokeDashoffset: '120', offset: 0 },
      { strokeDashoffset: '0', offset: 0.24 },
      { strokeDashoffset: '0', offset: 0.68 },
      { strokeDashoffset: '-120', offset: 1 },
    ])
  })
})
