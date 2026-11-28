import { describe, expect, test } from 'vitest'

import { type HollowUniforms } from '#ps/Site.Ffi.HollowMark'
import {
  type HollowInput,
  type HollowState,
  applyPointer,
  hollowFrame,
  initialHollowState,
  rasterLayout,
} from '#ps/Site.Hollow.Simulation'

const fullTurn = Math.PI * 2
const frameMilliseconds = 16

const frameInput = (
  timestamp: number,
  overrides: Partial<HollowInput> = {},
): HollowInput => ({
  timestamp,
  startedAt: 0,
  reduceMotion: false,
  labHoverTarget: 0,
  canvasWidth: 96,
  canvasHeight: 96,
  ...overrides,
})

type Run = Readonly<{
  state: HollowState
  uniforms: ReadonlyArray<HollowUniforms>
  now: number
}>

const runFrames = (
  state: HollowState,
  from: number,
  count: number,
  overrides: Partial<HollowInput> = {},
): Run =>
  Array.from({ length: count }).reduce<Run>(
    (run, _, index) => {
      const timestamp = from + (index + 1) * frameMilliseconds
      const frame = hollowFrame(run.state, frameInput(timestamp, overrides))
      return {
        state: frame.state,
        uniforms: [...run.uniforms, frame.uniforms],
        now: timestamp,
      }
    },
    { state, uniforms: [], now: from },
  )

const lastUniforms = (run: Run): HollowUniforms => {
  const last = run.uniforms.at(-1)
  if (last === undefined) {
    throw new Error('no frames were run')
  }
  return last
}

const drag = (
  state: HollowState,
  points: ReadonlyArray<readonly [x: number, now: number]>,
  release: number,
): HollowState => {
  const [first, ...rest] = points
  if (first === undefined) {
    return state
  }
  const down = applyPointer(state, {
    kind: 'Down',
    x: first[0],
    now: first[1],
    width: 100,
  })
  const moved = rest.reduce(
    (current, [x, now]) =>
      applyPointer(current, { kind: 'Move', x, now, width: 100 }),
    down,
  )
  const last = points.at(-1) ?? first
  return applyPointer(moved, {
    kind: 'Up',
    x: last[0],
    now: release,
    width: 100,
  })
}

describe('dragging the mark', () => {
  test('turns it by the share of its width the pointer travels', () => {
    const state = initialHollowState(0)
    const down = applyPointer(state, {
      kind: 'Down',
      x: 50,
      now: 100,
      width: 100,
    })
    const moved = applyPointer(down, {
      kind: 'Move',
      x: 75,
      now: 150,
      width: 100,
    })

    expect(down.isDragging).toBe(true)
    expect(moved.motion.targetAngle).toBeCloseTo(Math.PI / 2, 12)
  })

  test('ignores pointer movement when no drag has started', () => {
    const state = initialHollowState(0)

    expect(
      applyPointer(state, { kind: 'Move', x: 90, now: 10, width: 100 }),
    ).toEqual(state)
  })

  test('keeps a zero-width canvas from dividing by zero', () => {
    const down = applyPointer(initialHollowState(0), {
      kind: 'Down',
      x: 0,
      now: 0,
      width: 0,
    })
    const moved = applyPointer(down, { kind: 'Move', x: 1, now: 0, width: 0 })

    expect(Number.isFinite(moved.motion.targetAngle)).toBe(true)
    expect(Number.isFinite(moved.motion.angularVelocity)).toBe(true)
  })

  test('follows the pointer while held, without spinning on by itself', () => {
    const down = applyPointer(initialHollowState(0), {
      kind: 'Down',
      x: 0,
      now: 0,
      width: 100,
    })
    const moved = applyPointer(down, {
      kind: 'Move',
      x: 25,
      now: 16,
      width: 100,
    })
    const held = runFrames(moved, 16, 200)

    expect(lastUniforms(held).angle).toBeCloseTo(Math.PI / 2, 6)
  })

  test('a flick spins on after release, then comes to rest on a whole turn', () => {
    const flicked = drag(
      initialHollowState(0),
      [
        [0, 0],
        [20, 16],
        [40, 32],
      ],
      40,
    )
    const coasting = runFrames(flicked, 40, 30)
    const rest = runFrames(coasting.state, coasting.now, 2000)
    const final = lastUniforms(rest)

    expect(lastUniforms(coasting).angle).toBeGreaterThan((40 / 100) * fullTurn)
    expect(final.angle).toBe(0)
    expect(rest.state.motion.angularVelocity).toBe(0)
    expect(rest.state.motion.isInteractionActive).toBe(false)
  })

  test('a release after the pointer paused does not spin on', () => {
    const paused = drag(
      initialHollowState(0),
      [
        [0, 0],
        [10, 16],
      ],
      16 + 81,
    )

    expect(paused.motion.angularVelocity).toBe(0)
    expect(paused.isDragging).toBe(false)
  })

  test('a release just inside the pause keeps the spin', () => {
    const quick = drag(
      initialHollowState(0),
      [
        [0, 0],
        [10, 16],
      ],
      16 + 80,
    )

    expect(quick.motion.angularVelocity).toBeGreaterThan(0)
  })

  test('holds the idle animation clock while the mark is handled', () => {
    const idle = runFrames(initialHollowState(0), 0, 10)
    const clockBefore = lastUniforms(idle).time
    const down = applyPointer(idle.state, {
      kind: 'Down',
      x: 0,
      now: idle.now,
      width: 100,
    })
    const held = runFrames(down, idle.now, 10)

    expect(clockBefore).toBeGreaterThan(0)
    expect(lastUniforms(held).time).toBe(clockBefore)
  })
})

describe('a frame with motion allowed', () => {
  test('zooms in over the first 0.9 seconds', () => {
    const run = runFrames(initialHollowState(0), 0, 100)

    expect(run.uniforms[0]?.intro).toBeCloseTo(16 / 900, 12)
    expect(lastUniforms(run).intro).toBe(1)
  })

  test('eases toward the lab hover instead of jumping', () => {
    const run = runFrames(initialHollowState(0), 0, 400, { labHoverTarget: 1 })

    expect(run.uniforms[0]?.labHover).toBeGreaterThan(0)
    expect(run.uniforms[0]?.labHover).toBeLessThan(0.1)
    expect(lastUniforms(run).labHover).toBeGreaterThan(0.99)
  })

  test('treats a long gap between frames as one short frame', () => {
    const run = runFrames(initialHollowState(0), 0, 1)
    const late = hollowFrame(run.state, frameInput(run.now + 5000))

    expect(late.uniforms.time - lastUniforms(run).time).toBeCloseTo(0.04, 12)
  })
})

describe('a frame with reduced motion', () => {
  const reduced = { reduceMotion: true }

  test('is a still: no clock, the cube parked, no zoom', () => {
    const { uniforms } = hollowFrame(
      initialHollowState(0),
      frameInput(0, { ...reduced, canvasWidth: 200, canvasHeight: 100 }),
    )

    expect(uniforms.time).toBe(0)
    expect(uniforms.cubeAngle).toBe(0.48)
    expect(uniforms.intro).toBe(1)
    expect(uniforms.aspect).toBe(2)
  })

  test('shows the lab hover at once', () => {
    const { uniforms } = hollowFrame(
      initialHollowState(0),
      frameInput(16, { ...reduced, labHoverTarget: 1 }),
    )

    expect(uniforms.labHover).toBe(1)
  })

  test('turns exactly with the pointer and parks on the nearest whole turn', () => {
    const down = applyPointer(initialHollowState(0), {
      kind: 'Down',
      x: 0,
      now: 0,
      width: 100,
    })
    const moved = applyPointer(down, {
      kind: 'Move',
      x: 70,
      now: 16,
      width: 100,
    })
    const held = hollowFrame(moved, frameInput(32, reduced))
    const released = applyPointer(held.state, {
      kind: 'Up',
      x: 70,
      now: 40,
      width: 100,
    })
    const parked = hollowFrame(released, frameInput(48, reduced))

    expect(held.uniforms.angle).toBeCloseTo(0.7 * fullTurn, 12)
    expect(parked.uniforms.angle).toBeCloseTo(fullTurn, 12)
    expect(parked.state.motion.angularVelocity).toBe(0)
  })

  test('produces the same uniforms frame after frame', () => {
    const run = runFrames(initialHollowState(0), 0, 5, reduced)

    expect(new Set(run.uniforms.map(value => JSON.stringify(value))).size).toBe(
      1,
    )
  })
})

describe('the raster layout', () => {
  test('backs the canvas at the device pixel ratio', () => {
    expect(rasterLayout({ width: 100, height: 50 }, 2)).toEqual({
      canvasWidth: 200,
      canvasHeight: 100,
    })
  })

  test('clamps the ratio to between one and six', () => {
    expect(rasterLayout({ width: 10, height: 10 }, 9).canvasWidth).toBe(60)
    expect(rasterLayout({ width: 10, height: 10 }, 0.5).canvasWidth).toBe(10)
  })

  test('rounds a half pixel to the even side, as the live build does', () => {
    expect(rasterLayout({ width: 16.5, height: 17.5 }, 1)).toEqual({
      canvasWidth: 16,
      canvasHeight: 18,
    })
  })
})
