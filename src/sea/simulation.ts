import * as Simulation from '../../ps/output/Site.Sea.Simulation/index.js'

export type FrameTiming = Readonly<{
  seconds: number
  duration: number
  intro: number
}>

export type Point = Readonly<{ x: number; y: number }>

export type SeaMotion = Readonly<{
  target: Point
  smooth: Point
  previous: Point
  velocity: Point
  labHover: number
}>

export type Size = Readonly<{ width: number; height: number }>

export type MotionStep = Readonly<{
  isDragging: boolean
  duration: number
  labHoverTarget: number
}>

export type RenderLayout = Readonly<{
  canvasWidth: number
  canvasHeight: number
  pixelRatio: number
  sceneWidth: number
  sceneHeight: number
}>

export type PointerKind = 'Down' | 'Move' | 'Up'

export type SeaPointer = Readonly<{
  kind: PointerKind
  position: Point
  size: Size
}>

export type Drag =
  | Readonly<{ _tag: 'Released' }>
  | Readonly<{ _tag: 'Dragging'; start: Point; base: Point }>

export type SeaState = Readonly<{
  motion: SeaMotion
  previousFrameTime: number
  drag: Drag
}>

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

// Implementasinya ditulis di PureScript (ps/src/Site/Sea/Simulation.purs). Anotasi di
// bawah adalah kontraknya: tsc menolak bila tipe hasil generator
// (ps/output/*/index.d.ts) tidak cocok dengan API yang dipakai modul lain.
export const frameTiming: (
  timestamp: number,
  previousTimestamp: number,
  startedAt: number,
) => FrameTiming = Simulation.frameTiming

export const initialSeaMotion: (labHover: number) => SeaMotion =
  Simulation.initialSeaMotion

export const cubeBounds: Readonly<{
  x: Readonly<{ lower: number; upper: number }>
  y: Readonly<{ lower: number; upper: number }>
}> = Simulation.cubeBounds

export const dragTarget: (
  base: Point,
  start: Point,
  current: Point,
  size: Size,
) => Point = Simulation.dragTarget

export const retarget: (motion: SeaMotion, target: Point) => SeaMotion =
  Simulation.retarget

export const stepMotion: (motion: SeaMotion, step: MotionStep) => SeaMotion =
  Simulation.stepMotion

export const renderLayout: (
  size: Size,
  devicePixelRatio: number,
) => RenderLayout = Simulation.renderLayout

export const initialSeaState: (
  startedAt: number,
  labHover: number,
) => SeaState = Simulation.initialSeaState

export const applyPointer: (state: SeaState, pointer: SeaPointer) => SeaState =
  Simulation.applyPointer

export const seaFrame: (
  state: SeaState,
  input: SeaInput,
) => Readonly<{ state: SeaState; uniforms: SeaUniforms }> = Simulation.seaFrame

export const isSameUniforms: (
  left: SeaUniforms,
  right: SeaUniforms,
) => boolean = Simulation.isSameUniforms
