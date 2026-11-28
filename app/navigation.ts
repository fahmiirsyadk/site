import { Schema } from 'effect'

import { UiSchema } from '@effect/ui'

import { AppRoute } from './route.ts'

export const Navigation = UiSchema.TaggedEnum({
  Settled: {},
  Leaving: { route: AppRoute, revision: Schema.Int },
})
export type Navigation = typeof Navigation.Type
