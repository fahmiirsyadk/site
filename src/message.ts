import { Schema } from 'effect'

import { UiSchema } from '@effect/ui'

import { AppRoute } from './route.ts'
import { Theme } from './theme.ts'

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
  // Link internal diikuti, dari shell App atau dari event halaman di bawahnya.
  RequestedNavigation: { route: AppRoute },
  CompletedWaitBeforeNavigation: { route: AppRoute, revision: Schema.Int },
  EnteredLabLink: {},
  LeftLabLink: {},
  ToggledTheme: {},
  CompletedBootTheme: { theme: Theme },
})
export type AppMessage = typeof AppMessage.Type
