import { Schema } from 'effect'

import { Navigation } from './navigation.ts'
import { AppRoute } from './route.ts'
import { Theme } from './theme.ts'

export const LabLinkState = Schema.Literals(['Resting', 'Engaged'])
export type LabLinkState = typeof LabLinkState.Type

export const AppModel = Schema.Struct({
  route: AppRoute,
  theme: Theme,
  labLink: LabLinkState,
  navigation: Navigation,
  navigationRevision: Schema.Int,
  // true sejak route pertama kali berganti di client. Halaman post yang
  // dibuka setelahnya memunculkan body-nya bertahap.
  navigated: Schema.Boolean,
})
export type AppModel = typeof AppModel.Type
