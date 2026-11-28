import { Array, Option } from 'effect'

import * as Plan from '../../ps/output/Site.Scribble.Plan/index.js'

export type ScribbleKeyframe = Readonly<{
  strokeDashoffset: string
  offset: number
}>

export const scribbleVariants: Array.NonEmptyReadonlyArray<string> =
  Plan.scribbleVariants

export const scribbleVariantCount: number = Plan.scribbleVariantCount

export const scribblePathAt: (index: number) => string = Plan.scribblePathAt

export const selectScribble: (
  maybePrevious: Option.Option<number>,
  candidate: number,
) => number = Plan.selectScribble

export const scribbleCycleMilliseconds: number = Plan.scribbleCycleMilliseconds

export const scribbleEasing: string = Plan.scribbleEasing

export const scribbleKeyframes: (
  pathLength: number,
) => ReadonlyArray<ScribbleKeyframe> = Plan.scribbleKeyframes
