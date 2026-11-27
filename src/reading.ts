import { Option, Schema } from 'effect'
import { defineTaggedUnion } from 'foldkit/schema'

import * as Reading from '../ps/output/Site.Reading/index.js'

export const HeadingPosition = Schema.Struct({
  id: Schema.String,
  level: Schema.Int,
  progress: Schema.Int,
})
export type HeadingPosition = typeof HeadingPosition.Type

export const ReadingProgress = Schema.Struct({
  percent: Schema.Int,
  headings: Schema.Array(HeadingPosition),
})
export type ReadingProgress = typeof ReadingProgress.Type

export const emptyReadingProgress: ReadingProgress = {
  percent: 0,
  headings: [],
}

export const ProgressCommand = defineTaggedUnion({
  AdjustBy: { delta: Schema.Int },
  SelectAt: { percent: Schema.Int },
})
export type ProgressCommand = typeof ProgressCommand.Type

export type HeadingGeometry = Readonly<{
  id: string
  level: number
  top: number
}>

export type Geometry = Readonly<{
  scrollTop: number
  scrollHeight: number
  clientHeight: number
  rootTop: number
  headings: ReadonlyArray<HeadingGeometry>
}>

// Implementasinya ditulis di PureScript (ps/src/Site/Reading.purs). Anotasi di bawah
// adalah kontraknya: tsc menolak bila tipe hasil generator (ps/output/*/index.d.ts)
// tidak cocok dengan API yang dipakai modul lain.
export const clampPercent: (value: number) => number = Reading.clampPercent

export const clampProgress: (value: number) => number = Reading.clampProgress

export const scrollPercentage: (offset: number, range: number) => number =
  Reading.scrollPercentage

export const progressScrollTarget: (range: number, percent: number) => number =
  Reading.progressScrollTarget

export const readingProgressOf: (geometry: Geometry) => ReadingProgress =
  Reading.readingProgressOf

export const progressCommandOf: (
  key: string,
) => Option.Option<ProgressCommand> = Reading.progressCommandOf
