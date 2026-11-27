import * as Simulation from '../../ps/output/Site.Hollow.Simulation/index.js'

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

// Implementasinya ditulis di PureScript (ps/src/Site/Hollow/Simulation.purs). Anotasi di
// bawah adalah kontraknya: tsc menolak bila tipe hasil generator
// (ps/output/*/index.d.ts) tidak cocok dengan API yang dipakai modul lain.
export const initialHollowMotion: HollowMotion = Simulation.initialHollowMotion

export const stepHollowMotion: (
  frame: Readonly<{
    isDragging: boolean
    frameDuration: number
    reduceMotion: boolean
  }>,
  motion: HollowMotion,
) => HollowMotion = Simulation.stepHollowMotion

export const stepHollowVisual: (
  frameDuration: number,
  labHoverTarget: number,
  isInteractionActive: boolean,
  reduceMotion: boolean,
  visual: HollowVisual,
) => HollowVisual = Simulation.stepHollowVisual

export const initialHollowState: (startedAt: number) => HollowState =
  Simulation.initialHollowState

export const hollowFrame: (
  state: HollowState,
  input: HollowInput,
) => Readonly<{ state: HollowState; uniforms: HollowUniforms }> =
  Simulation.hollowFrame

export const applyPointer: (
  state: HollowState,
  event: HollowPointerEvent,
) => HollowState = Simulation.applyPointer

export const isSameUniforms: (
  left: HollowUniforms,
  right: HollowUniforms,
) => boolean = Simulation.isSameUniforms

export const rasterLayout: (
  size: Readonly<{ width: number; height: number }>,
  devicePixelRatio: number,
) => RasterLayout = Simulation.rasterLayout
