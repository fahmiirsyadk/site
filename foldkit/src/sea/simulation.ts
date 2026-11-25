export type FrameTiming = Readonly<{
  seconds: number
  duration: number
  intro: number
}>

const longestFrameMilliseconds = 40
const introSeconds = 2

export const frameTiming = (
  timestamp: number,
  previousTimestamp: number,
  startedAt: number,
): FrameTiming => {
  const seconds = (timestamp - startedAt) / 1000
  return {
    seconds,
    duration: Math.min(timestamp - previousTimestamp, longestFrameMilliseconds),
    intro: Math.min(1, seconds / introSeconds),
  }
}

export type Point = Readonly<{ x: number; y: number }>

export type SeaMotion = Readonly<{
  target: Point
  smooth: Point
  previous: Point
  velocity: Point
  labHover: number
}>

const origin: Point = { x: 0, y: 0 }

export const initialSeaMotion = (labHover: number): SeaMotion => ({
  target: origin,
  smooth: origin,
  previous: origin,
  velocity: origin,
  labHover,
})

const clamp = (lower: number, upper: number, value: number): number =>
  Math.max(lower, Math.min(upper, value))

export const cubeBounds = {
  x: { lower: -7, upper: 7 },
  y: { lower: 0, upper: 11 },
}

const dragReach: Point = { x: 10, y: 8 }

export type Size = Readonly<{ width: number; height: number }>

export const dragTarget = (
  base: Point,
  start: Point,
  current: Point,
  size: Size,
): Point => ({
  x: base.x + ((current.x - start.x) / Math.max(1, size.width)) * dragReach.x,
  y: base.y - ((current.y - start.y) / Math.max(1, size.height)) * dragReach.y,
})

export const retarget = (motion: SeaMotion, target: Point): SeaMotion => ({
  ...motion,
  target: {
    x: clamp(cubeBounds.x.lower, cubeBounds.x.upper, target.x),
    y: clamp(cubeBounds.y.lower, cubeBounds.y.upper, target.y),
  },
})

export type MotionStep = Readonly<{
  isDragging: boolean
  duration: number
  labHoverTarget: number
}>

const chaseRate = 0.05
const velocityRate = 0.06
const releasedDamping = 0.95
const labHoverRate = 0.003

const stepAxis = (
  motion: SeaMotion,
  axis: 'x' | 'y',
  damping: number,
): Readonly<{ smooth: number; velocity: number }> => {
  const smooth =
    motion.smooth[axis] +
    (motion.target[axis] - motion.smooth[axis]) * chaseRate
  const delta = smooth - motion.previous[axis]
  const velocity =
    motion.velocity[axis] + (delta * 60 - motion.velocity[axis]) * velocityRate
  return { smooth, velocity: velocity * damping }
}

export const stepMotion = (motion: SeaMotion, step: MotionStep): SeaMotion => {
  const damping = step.isDragging ? 1 : releasedDamping
  const x = stepAxis(motion, 'x', damping)
  const y = stepAxis(motion, 'y', damping)
  const smooth = { x: x.smooth, y: y.smooth }
  return {
    target: motion.target,
    smooth,
    previous: smooth,
    velocity: { x: x.velocity, y: y.velocity },
    labHover:
      motion.labHover +
      (step.labHoverTarget - motion.labHover) *
        Math.min(1, step.duration * labHoverRate),
  }
}

export type RenderLayout = Readonly<{
  canvasWidth: number
  canvasHeight: number
  pixelRatio: number
  sceneWidth: number
  sceneHeight: number
}>

const largestPixelRatio = 1.5
const sceneAreaBudget = 220_000
const largestSceneRatio = 0.85

export const renderLayout = (
  { width, height }: Size,
  devicePixelRatio: number,
): RenderLayout => {
  const area = Math.max(1, width * height)
  const pixelRatio = Math.min(largestPixelRatio, Math.max(1, devicePixelRatio))
  const sceneRatio = Math.min(
    largestSceneRatio,
    Math.sqrt(sceneAreaBudget / area),
  )
  return {
    canvasWidth: Math.max(1, Math.round(width * pixelRatio)),
    canvasHeight: Math.max(1, Math.round(height * pixelRatio)),
    pixelRatio,
    sceneWidth: Math.max(1, Math.floor(width * sceneRatio)),
    sceneHeight: Math.max(1, Math.floor(height * sceneRatio)),
  }
}

export type PointerKind = 'Down' | 'Move' | 'Up'

export type SeaPointer = Readonly<{
  kind: PointerKind
  position: Point
  size: Size
}>

export type Drag =
  | Readonly<{ _tag: 'Released' }>
  | Readonly<{ _tag: 'Dragging'; start: Point; base: Point }>

const released: Drag = { _tag: 'Released' }

export type SeaState = Readonly<{
  motion: SeaMotion
  previousFrameTime: number
  drag: Drag
}>

export const initialSeaState = (
  startedAt: number,
  labHover: number,
): SeaState => ({
  motion: initialSeaMotion(labHover),
  previousFrameTime: startedAt,
  drag: released,
})

export const applyPointer = (
  state: SeaState,
  pointer: SeaPointer,
): SeaState => {
  if (pointer.kind === 'Down') {
    return {
      ...state,
      drag: {
        _tag: 'Dragging',
        start: pointer.position,
        base: state.motion.target,
      },
    }
  }
  if (pointer.kind === 'Up') {
    return { ...state, drag: released }
  }
  if (state.drag._tag === 'Released') {
    return state
  }
  return {
    ...state,
    motion: retarget(
      state.motion,
      dragTarget(
        state.drag.base,
        state.drag.start,
        pointer.position,
        pointer.size,
      ),
    ),
  }
}

export type SeaUniforms = Readonly<{
  time: number
  resolution: Point
  cube: Point
  velocity: Point
  dark: number
  intro: number
  labHover: number
}>

export type SeaInput = Readonly<{
  timestamp: number
  startedAt: number
  labHoverTarget: number
  scene: Size
  isDark: boolean
  reduceMotion: boolean
}>

const resolutionHeightScale = 1.92

export const seaFrame = (
  state: SeaState,
  input: SeaInput,
): Readonly<{ state: SeaState; uniforms: SeaUniforms }> => {
  const timing = frameTiming(
    input.timestamp,
    state.previousFrameTime,
    input.startedAt,
  )
  const motion = stepMotion(state.motion, {
    isDragging: state.drag._tag === 'Dragging',
    duration: timing.duration,
    labHoverTarget: input.labHoverTarget,
  })
  const resolution = {
    x: input.scene.width,
    y: input.scene.height * resolutionHeightScale,
  }
  const dark = input.isDark ? 1 : 0
  const uniforms: SeaUniforms = input.reduceMotion
    ? {
        time: 0,
        resolution,
        cube: motion.target,
        velocity: origin,
        dark,
        intro: 1,
        labHover: input.labHoverTarget,
      }
    : {
        time: timing.seconds,
        resolution,
        cube: motion.smooth,
        velocity: motion.velocity,
        dark,
        intro: timing.intro,
        labHover: motion.labHover,
      }
  return {
    state: { ...state, motion, previousFrameTime: input.timestamp },
    uniforms,
  }
}

const isSamePoint = (left: Point, right: Point): boolean =>
  left.x === right.x && left.y === right.y

export const isSameUniforms = (
  left: SeaUniforms,
  right: SeaUniforms,
): boolean =>
  left.time === right.time &&
  isSamePoint(left.resolution, right.resolution) &&
  isSamePoint(left.cube, right.cube) &&
  isSamePoint(left.velocity, right.velocity) &&
  left.dark === right.dark &&
  left.intro === right.intro &&
  left.labHover === right.labHover
