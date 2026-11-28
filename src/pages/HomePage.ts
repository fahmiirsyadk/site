import { Effect, Option } from 'effect'

import { Command } from '@effect/ui'
import { Html } from '@effect/ui/html'

import * as HomeCommand from '../../ps/output/Site.HomeCommand/index.js'
import { homeView } from '../../ps/output/Site.View.Home/index.js'
import { publishedPosts } from '../content.ts'
import { statusOf } from '../github.ts'
import { type AppRoute } from '../route.ts'
import {
  HomePageEvents,
  HomePageMessage,
  HomePageModel,
} from './HomePageSchema.ts'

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

const homeMessages = {
  navigate: (route: AppRoute) => HomePageMessage.ClickedInternalLink({ route }),
  engagedGitHubPreview: HomePageMessage.EngagedGitHubPreview(),
}

export const HomePage = Html.component({
  name: 'HomePage',
  model: HomePageModel,
  message: HomePageMessage,
  events: HomePageEvents,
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
    homeView(h)(homeMessages)(publishedPosts)(
      statusOf(
        model.gitHubProfile,
        model.gitHubContributions,
        model.gitHubFailed,
      ),
    ),
})
