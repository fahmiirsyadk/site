import { describe, expect, test } from 'vitest'

import {
  type SeaInput,
  type SeaState,
  applyPointer,
  initialSeaState,
  renderLayout,
  seaFrame,
} from '../../ps/output/Site.Sea.Simulation/index.js'

const footer = { width: 600, height: 300 }

const inputAt = (
  timestamp: number,
  overrides: Partial<SeaInput> = {},
): SeaInput => ({
  timestamp,
  startedAt: 0,
  labHoverTarget: 0,
  scene: footer,
  isDark: false,
  reduceMotion: false,
  ...overrides,
})

const drag = (
  state: SeaState,
  from: { x: number; y: number },
  to: { x: number; y: number },
): SeaState => {
  const pressed = applyPointer(state, {
    kind: 'Down',
    position: from,
    size: footer,
  })
  const moved = applyPointer(pressed, {
    kind: 'Move',
    position: to,
    size: footer,
  })
  return applyPointer(moved, { kind: 'Up', position: to, size: footer })
}

const runFrames = (
  state: SeaState,
  timestamps: ReadonlyArray<number>,
  overrides: Partial<SeaInput> = {},
) =>
  timestamps.reduce(
    ({ state: current }, timestamp) =>
      seaFrame(current, inputAt(timestamp, overrides)),
    seaFrame(state, inputAt(0, overrides)),
  )

const frameEvery16ms = (count: number): ReadonlyArray<number> =>
  Array.from({ length: count }, (_, index) => (index + 1) * 16)

describe('sea frame', () => {
  test('fades the sea in over its first two seconds', () => {
    const start = initialSeaState(0, 0)

    expect(seaFrame(start, inputAt(0)).uniforms.intro).toBe(0)
    expect(seaFrame(start, inputAt(1000)).uniforms.intro).toBe(0.5)
    expect(seaFrame(start, inputAt(2000)).uniforms.intro).toBe(1)
    expect(seaFrame(start, inputAt(9000)).uniforms.intro).toBe(1)
  })

  test('reports the theme in light and dark', () => {
    const start = initialSeaState(0, 0)

    expect(seaFrame(start, inputAt(16)).uniforms.dark).toBe(0)
    expect(seaFrame(start, inputAt(16, { isDark: true })).uniforms.dark).toBe(1)
  })

  test('eases the cube toward where it was dragged', () => {
    const dragged = drag(
      initialSeaState(0, 0),
      { x: 100, y: 200 },
      { x: 220, y: 200 },
    )
    const first = seaFrame(dragged, inputAt(16)).uniforms.cube.x
    const later = runFrames(dragged, frameEvery16ms(400)).uniforms.cube.x

    expect(dragged.motion.target.x).toBeCloseTo(2)
    expect(first).toBeGreaterThan(0)
    expect(first).toBeLessThan(2)
    expect(later).toBeCloseTo(2, 3)
  })

  test('a long pause between frames does not make the lab hover jump', () => {
    const start = initialSeaState(0, 0)
    const afterPause = seaFrame(start, inputAt(60_000, { labHoverTarget: 1 }))

    expect(afterPause.uniforms.labHover).toBeCloseTo(0.12)
  })
})

describe('with reduced motion', () => {
  const reduced = { reduceMotion: true }

  test('the sea is still, fully shown and keeps no velocity', () => {
    const dragged = drag(
      initialSeaState(0, 0),
      { x: 0, y: 0 },
      { x: 300, y: -150 },
    )
    const frame = runFrames(dragged, frameEvery16ms(3), reduced)

    expect(frame.uniforms.time).toBe(0)
    expect(frame.uniforms.intro).toBe(1)
    expect(frame.uniforms.velocity).toEqual({ x: 0, y: 0 })
    expect(frame.uniforms.cube).toEqual(dragged.motion.target)
  })

  test('the lab hover and the theme apply at once', () => {
    const frame = seaFrame(
      initialSeaState(0, 0),
      inputAt(16, { ...reduced, labHoverTarget: 1, isDark: true }),
    )

    expect(frame.uniforms.labHover).toBe(1)
    expect(frame.uniforms.dark).toBe(1)
  })

  test('the next frame is identical when nothing changed', () => {
    const start = initialSeaState(0, 0)
    const first = seaFrame(start, inputAt(16, reduced))
    const second = seaFrame(first.state, inputAt(32, reduced))

    expect(second.uniforms).toEqual(first.uniforms)
  })
})

describe('dragging the cube', () => {
  test('stays inside the sea however far the pointer goes', () => {
    const start = initialSeaState(0, 0)

    expect(
      drag(start, { x: 0, y: 0 }, { x: 10_000, y: 10_000 }).motion.target,
    ).toEqual({ x: 7, y: 0 })
    expect(
      drag(start, { x: 0, y: 0 }, { x: -10_000, y: -10_000 }).motion.target,
    ).toEqual({ x: -7, y: 11 })
  })

  test('moving without pressing does not move the cube', () => {
    const start = initialSeaState(0, 0)
    const moved = applyPointer(start, {
      kind: 'Move',
      position: { x: 400, y: 0 },
      size: footer,
    })

    expect(moved).toEqual(start)
  })

  test('the pointer no longer steers once released', () => {
    const released = drag(
      initialSeaState(0, 0),
      { x: 0, y: 0 },
      { x: 60, y: 0 },
    )
    const afterwards = applyPointer(released, {
      kind: 'Move',
      position: { x: 600, y: 0 },
      size: footer,
    })

    expect(afterwards.motion.target).toEqual(released.motion.target)
  })

  test('a second drag continues from where the first one left the cube', () => {
    const once = drag(initialSeaState(0, 0), { x: 0, y: 0 }, { x: 60, y: 0 })
    const twice = drag(once, { x: 500, y: 0 }, { x: 560, y: 0 })

    expect(twice.motion.target.x).toBeCloseTo(2 * once.motion.target.x)
  })
})

describe('render layout', () => {
  test('backs the canvas at the device pixel ratio, between 1 and 1.5', () => {
    expect(renderLayout(footer, 0.5).canvasWidth).toBe(600)
    expect(renderLayout(footer, 1.25).canvasWidth).toBe(750)
    expect(renderLayout(footer, 3).canvasWidth).toBe(900)
    expect(renderLayout(footer, 3).pixelRatio).toBe(1.5)
  })

  test('renders the water below CSS resolution and shrinks it on large footers', () => {
    const small = renderLayout({ width: 400, height: 200 }, 2)
    const large = renderLayout({ width: 2400, height: 400 }, 2)

    expect(small.sceneWidth).toBe(340)
    expect(large.sceneWidth * large.sceneHeight).toBeLessThanOrEqual(220_000)
    expect(large.sceneWidth).toBeLessThan(2400 * 0.85)
  })

  test('never sizes a buffer below one pixel', () => {
    expect(renderLayout({ width: 0, height: 0 }, 1)).toEqual({
      canvasWidth: 1,
      canvasHeight: 1,
      pixelRatio: 1,
      sceneWidth: 1,
      sceneHeight: 1,
    })
  })
})
