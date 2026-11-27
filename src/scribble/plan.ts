import { Array, Option } from 'effect'

import * as Plan from '../../ps/output/Site.Scribble.Plan/index.js'

export type ScribbleKeyframe = Readonly<{
  strokeDashoffset: string
  offset: number
}>

// Implementasinya ditulis di PureScript (ps/src/Site/Scribble/Plan.purs). Anotasi di
// bawah adalah kontraknya: tsc menolak bila tipe hasil generator
// (ps/output/*/index.d.ts) tidak cocok dengan API yang dipakai modul lain.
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
