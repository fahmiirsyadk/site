import { Effect, Option } from 'effect'

import { Command } from '@effect/ui'
import { Html } from '@effect/ui/html'

import * as HomeCommand from '../../ps/output/Site.HomeCommand/index.js'
import { statusOf } from '../github.ts'
import { HomeView } from '../view/home.ts'
import {
  HomePageEvents,
  HomePageMessage,
  HomePageModel,
} from './HomePageSchema.ts'

// COMMAND

// Isi Command ditulis di PureScript (ps/src/Site/HomeCommand.purs). Anotasinya
// adalah kontrak terhadap tipe hasil generator.
const loadGitHubProfile: Effect.Effect<HomePageMessage> =
  HomeCommand.loadGitHubProfile

const loadGitHubContributions: Effect.Effect<HomePageMessage> =
  HomeCommand.loadGitHubContributions

export const LoadGitHubProfile = Command.make(
  'LoadGitHubProfile',
  {},
  () => loadGitHubProfile,
)

export const LoadGitHubContributions = Command.make(
  'LoadGitHubContributions',
  {},
  () => loadGitHubContributions,
)

// COMPONENT

export const HomePage = Html.component({
  name: 'HomePage',
  model: HomePageModel,
  message: HomePageMessage,
  events: HomePageEvents,
  // Setelah Back, request yang belum selesai tidak jalan lagi, jadi preview
  // boleh meminta ulang kalau datanya belum lengkap.
  restore: model => ({
    ...model,
    gitHubRequested:
      model.gitHubFailed ||
      (Option.isSome(model.gitHubProfile) &&
        Option.isSome(model.gitHubContributions)),
  }),
}).make({
  init: () => ({
    gitHubProfile: Option.none(),
    gitHubContributions: Option.none(),
    gitHubFailed: false,
    gitHubRequested: false,
  }),
  update: {
    EngagedGitHubPreview: $ =>
      $.model.gitHubRequested
        ? $.model
        : $.evolve({ gitHubRequested: true })
            .run(LoadGitHubProfile.make())
            .run(LoadGitHubContributions.make()),
    SucceededLoadGitHubProfile: ($, { profile }) =>
      $.evolve({ gitHubProfile: Option.some(profile) }),
    FailedLoadGitHubProfile: $ => $.evolve({ gitHubFailed: true }),
    SucceededLoadGitHubContributions: ($, { contributions }) =>
      $.evolve({ gitHubContributions: Option.some(contributions) }),
    FailedLoadGitHubContributions: $ => $.evolve({ gitHubFailed: true }),
    ClickedInternalLink: ($, { route }) =>
      $.emit(HomePageEvents.RequestedNavigation({ route })),
  },
  view: (h, model) =>
    HomeView(
      h,
      statusOf(
        model.gitHubProfile,
        model.gitHubContributions,
        model.gitHubFailed,
      ),
    ),
})
