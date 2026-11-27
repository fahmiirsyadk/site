import { Option } from 'effect'

import * as Layout from '../../ps/output/Site.Dither.Layout/index.js'

export type Ink = Readonly<{ red: number; green: number; blue: number }>

export type DitherBox = Readonly<{
  width: number
  height: number
  devicePixelRatio: number
}>

export type DitherGrid = Readonly<{
  columns: number
  rows: number
  cssWidth: number
  cssHeight: number
}>

export type SourceSize = Readonly<{ width: number; height: number }>

export type Crop = Readonly<{
  x: number
  y: number
  width: number
  height: number
}>

// Implementasinya ditulis di PureScript (ps/src/Site/Dither/Layout.purs). Anotasi di
// bawah adalah kontraknya: tsc menolak bila tipe hasil generator
// (ps/output/*/index.d.ts) tidak cocok dengan API yang dipakai modul lain.
export const fallbackInk: Ink = Layout.fallbackInk

export const parseInk: (value: string) => Option.Option<Ink> = Layout.parseInk

export const inkFromProperty: (value: string) => Ink = Layout.inkFromProperty

export const ditherGrid: (box: DitherBox) => DitherGrid = Layout.ditherGrid

export const isSameGrid: (left: DitherGrid, right: DitherGrid) => boolean =
  Layout.isSameGrid

export const coverCrop: (source: SourceSize, grid: DitherGrid) => Crop =
  Layout.coverCrop

export const revealProgress: (
  maybeStarted: Option.Option<number>,
  timestamp: number,
) => number = Layout.revealProgress

export const shouldDrawFrame: (
  reduceMotion: boolean,
  timestamp: number,
  previousTimestamp: number,
) => boolean = Layout.shouldDrawFrame
