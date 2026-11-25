import { Option, Schema } from 'effect'
import { defineTaggedUnion } from 'foldkit/schema'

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

const headingAnchorRatio = 0.35

export const clampPercent = (value: number): number =>
  Math.floor(clampProgress(value) + 0.5)

export const clampProgress = (value: number): number =>
  Math.min(100, Math.max(0, value))

export const scrollPercentage = (offset: number, range: number): number =>
  range <= 0 ? 0 : clampPercent((offset / range) * 100)

export const progressScrollTarget = (range: number, percent: number): number =>
  range * (clampProgress(percent) / 100)

export const readingProgressOf = (geometry: Geometry): ReadingProgress => {
  const range = Math.max(0, geometry.scrollHeight - geometry.clientHeight)
  const markerLine = geometry.clientHeight * headingAnchorRatio
  return {
    percent: scrollPercentage(geometry.scrollTop, range),
    headings: geometry.headings.map(heading => ({
      id: heading.id,
      level: heading.level,
      progress:
        range === 0
          ? 0
          : clampPercent(
              ((geometry.scrollTop +
                heading.top -
                geometry.rootTop -
                markerLine) /
                range) *
                100,
            ),
    })),
  }
}

const progressCommands: ReadonlyMap<string, ProgressCommand> = new Map<
  string,
  ProgressCommand
>([
  ['ArrowUp', ProgressCommand.AdjustBy({ delta: -5 })],
  ['ArrowLeft', ProgressCommand.AdjustBy({ delta: -5 })],
  ['ArrowDown', ProgressCommand.AdjustBy({ delta: 5 })],
  ['ArrowRight', ProgressCommand.AdjustBy({ delta: 5 })],
  ['PageUp', ProgressCommand.AdjustBy({ delta: -10 })],
  ['PageDown', ProgressCommand.AdjustBy({ delta: 10 })],
  ['Home', ProgressCommand.SelectAt({ percent: 0 })],
  ['End', ProgressCommand.SelectAt({ percent: 100 })],
])

export const progressCommandOf = (
  key: string,
): Option.Option<ProgressCommand> =>
  Option.fromUndefinedOr(progressCommands.get(key))
