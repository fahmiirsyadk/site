import { Schema } from 'effect'

import { UiSchema } from '@effect/ui'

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

export const ProgressCommand = UiSchema.TaggedEnum({
  AdjustBy: { delta: Schema.Int },
  SelectAt: { percent: Schema.Int },
})
export type ProgressCommand = typeof ProgressCommand.Type
