import { frameTiming } from '../sea/simulation'
import { roundHalfEven } from './rounding'

export type HollowMotion = Readonly<{
  targetAngle: number
  smoothAngle: number
  angularVelocity: number
  snapAngle: number
  isSnapping: boolean
  isInteractionActive: boolean
}>

export type HollowVisual = Readonly<{
  labHover: number
  seconds: number
}>

export type HollowState = Readonly<{
  motion: HollowMotion
  visual: HollowVisual
  previousFrameTime: number
  isDragging: boolean
  dragStartX: number
  dragStartAngle: number
  previousPointerX: number
  previousPointerTime: number
}>

export type PointerKind = 'Down' | 'Move' | 'Up'

export type HollowPointerEvent = Readonly<{
  kind: PointerKind
  x: number
  now: number
  width: number
}>

export type HollowInput = Readonly<{
  timestamp: number
  startedAt: number
  reduceMotion: boolean
  labHoverTarget: number
  canvasWidth: number
  canvasHeight: number
}>

export type HollowUniforms = Readonly<{
  angle: number
  cubeAngle: number
  aspect: number
  time: number
  labHover: number
  intro: number
}>

export type RasterLayout = Readonly<{
  canvasWidth: number
  canvasHeight: number
}>

const fullTurn = Math.PI * 2
const settledVelocity = 0.00025
const settledDistance = 0.0005
const staleReleaseMilliseconds = 80
const parkedCubeAngle = 0.48
const introSeconds = 0.9
const minimumPixelRatio = 1
const maximumPixelRatio = 6

export const initialHollowMotion: HollowMotion = {
  targetAngle: 0,
  smoothAngle: 0,
  angularVelocity: 0,
  snapAngle: 0,
  isSnapping: false,
  isInteractionActive: false,
}

const nearestTurn = (angle: number): number =>
  roundHalfEven(angle / fullTurn) * fullTurn

const smooth = (
  isInteractionActive: boolean,
  frameDuration: number,
  motion: HollowMotion,
): HollowMotion => ({
  ...motion,
  smoothAngle:
    motion.smoothAngle +
    (motion.targetAngle - motion.smoothAngle) *
      Math.min(1, frameDuration * 0.012),
  isInteractionActive,
})

const isSettledAt = (snapAngle: number, motion: HollowMotion): boolean =>
  Math.abs(motion.targetAngle - snapAngle) < settledDistance &&
  Math.abs(motion.smoothAngle - snapAngle) < settledDistance

const stepSnapping = (
  frameDuration: number,
  motion: HollowMotion,
): HollowMotion => {
  const targetAngle =
    motion.targetAngle +
    (motion.snapAngle - motion.targetAngle) * Math.min(1, frameDuration * 0.01)
  const next = smooth(true, frameDuration, { ...motion, targetAngle })
  return isSettledAt(motion.snapAngle, next) ? initialHollowMotion : next
}

const stepCoasting = (
  frameDuration: number,
  motion: HollowMotion,
): HollowMotion => {
  const targetAngle =
    motion.targetAngle + motion.angularVelocity * frameDuration
  const angularVelocity =
    motion.angularVelocity * 0.92 ** (frameDuration / 16.67)
  const shouldSnap = Math.abs(angularVelocity) < settledVelocity
  const snapAngle = shouldSnap ? nearestTurn(targetAngle) : motion.snapAngle
  const smoothed = smooth(true, frameDuration, {
    ...motion,
    targetAngle,
    angularVelocity: shouldSnap ? 0 : angularVelocity,
    snapAngle,
    isSnapping: shouldSnap,
  })
  return shouldSnap && isSettledAt(snapAngle, smoothed)
    ? initialHollowMotion
    : smoothed
}

export const stepHollowMotion = (
  frame: Readonly<{
    isDragging: boolean
    frameDuration: number
    reduceMotion: boolean
  }>,
  motion: HollowMotion,
): HollowMotion => {
  if (frame.isDragging && frame.reduceMotion) {
    return { ...motion, smoothAngle: motion.targetAngle }
  }
  if (frame.isDragging) {
    return smooth(true, frame.frameDuration, motion)
  }
  if (frame.reduceMotion) {
    const parked = nearestTurn(motion.targetAngle)
    return { ...initialHollowMotion, targetAngle: parked, smoothAngle: parked }
  }
  return motion.isSnapping
    ? stepSnapping(frame.frameDuration, motion)
    : stepCoasting(frame.frameDuration, motion)
}

export const stepHollowVisual = (
  frameDuration: number,
  labHoverTarget: number,
  isInteractionActive: boolean,
  reduceMotion: boolean,
  visual: HollowVisual,
): HollowVisual => ({
  labHover: reduceMotion
    ? labHoverTarget
    : visual.labHover +
      (labHoverTarget - visual.labHover) * Math.min(1, frameDuration * 0.003),
  seconds:
    isInteractionActive || reduceMotion
      ? visual.seconds
      : visual.seconds + frameDuration / 1000,
})

export const initialHollowState = (startedAt: number): HollowState => ({
  motion: initialHollowMotion,
  visual: { labHover: 0, seconds: 0 },
  previousFrameTime: startedAt,
  isDragging: false,
  dragStartX: 0,
  dragStartAngle: 0,
  previousPointerX: 0,
  previousPointerTime: 0,
})

export const hollowFrame = (
  state: HollowState,
  input: HollowInput,
): Readonly<{ state: HollowState; uniforms: HollowUniforms }> => {
  const timing = frameTiming(
    input.timestamp,
    state.previousFrameTime,
    input.startedAt,
  )
  const motion = stepHollowMotion(
    {
      isDragging: state.isDragging,
      frameDuration: timing.duration,
      reduceMotion: input.reduceMotion,
    },
    state.motion,
  )
  const visual = stepHollowVisual(
    timing.duration,
    input.labHoverTarget,
    motion.isInteractionActive,
    input.reduceMotion,
    state.visual,
  )
  return {
    state: {
      ...state,
      motion,
      visual,
      previousFrameTime: input.timestamp,
    },
    uniforms: {
      angle: motion.smoothAngle,
      cubeAngle: input.reduceMotion ? parkedCubeAngle : timing.seconds * 0.9,
      aspect: input.canvasWidth / input.canvasHeight,
      time: input.reduceMotion ? 0 : visual.seconds,
      labHover: visual.labHover,
      intro: input.reduceMotion
        ? 1
        : Math.min(1, timing.seconds / introSeconds),
    },
  }
}

const dragValues = (
  state: HollowState,
  event: HollowPointerEvent,
): Readonly<{ angle: number; velocity: number }> => {
  const width = Math.max(event.width, 1)
  const elapsed = Math.max(event.now - state.previousPointerTime, 1)
  return {
    angle:
      state.dragStartAngle + ((event.x - state.dragStartX) / width) * fullTurn,
    velocity:
      (((event.x - state.previousPointerX) / width) * fullTurn) / elapsed,
  }
}

export const applyPointer = (
  state: HollowState,
  event: HollowPointerEvent,
): HollowState => {
  switch (event.kind) {
    case 'Down':
      return {
        ...state,
        motion: {
          ...state.motion,
          angularVelocity: 0,
          isSnapping: false,
          isInteractionActive: true,
        },
        isDragging: true,
        dragStartX: event.x,
        dragStartAngle: state.motion.targetAngle,
        previousPointerX: event.x,
        previousPointerTime: event.now,
      }
    case 'Move': {
      if (!state.isDragging) {
        return state
      }
      const { angle, velocity } = dragValues(state, event)
      return {
        ...state,
        motion: {
          ...state.motion,
          targetAngle: angle,
          angularVelocity: velocity,
          isSnapping: false,
          isInteractionActive: true,
        },
        previousPointerX: event.x,
        previousPointerTime: event.now,
      }
    }
    case 'Up': {
      const isStale =
        event.now - state.previousPointerTime > staleReleaseMilliseconds
      return {
        ...state,
        motion: {
          ...state.motion,
          angularVelocity: isStale ? 0 : state.motion.angularVelocity,
          isInteractionActive: true,
        },
        isDragging: false,
      }
    }
  }
}

export const isSameUniforms = (
  left: HollowUniforms,
  right: HollowUniforms,
): boolean =>
  left.angle === right.angle &&
  left.cubeAngle === right.cubeAngle &&
  left.aspect === right.aspect &&
  left.time === right.time &&
  left.labHover === right.labHover &&
  left.intro === right.intro

export const rasterLayout = (
  size: Readonly<{ width: number; height: number }>,
  devicePixelRatio: number,
): RasterLayout => {
  const ratio = Math.min(
    maximumPixelRatio,
    Math.max(minimumPixelRatio, devicePixelRatio),
  )
  return {
    canvasWidth: Math.max(1, roundHalfEven(size.width * ratio)),
    canvasHeight: Math.max(1, roundHalfEven(size.height * ratio)),
  }
}
