import { Data, Effect, Option, Schema } from 'effect'

import { Command } from '@effect/ui'
import { Html } from '@effect/ui/html'

import {
  GitHubContributions,
  GitHubProfile,
  contributionsUrl,
  profileUrl,
  statusOf,
} from '../github.ts'
import { HomeView } from '../view/home.ts'
import {
  HomePageEvents,
  HomePageMessage,
  HomePageModel,
} from './HomePageSchema.ts'

// COMMAND

class GitHubRequestFailed extends Data.TaggedError('GitHubRequestFailed')<{
  readonly url: string
  readonly cause: unknown
}> {}

const fetchGitHubJson = <A, I>(url: string, schema: Schema.Codec<A, I>) =>
  Effect.tryPromise({
    try: async () => {
      const response = await fetch(url)
      if (!response.ok) {
        throw new Error(`${url} responded with ${response.status}`)
      }
      const body: unknown = await response.json()
      return body
    },
    catch: cause => new GitHubRequestFailed({ url, cause }),
  }).pipe(Effect.flatMap(Schema.decodeUnknownEffect(schema)))

export const LoadGitHubProfile = Command.make('LoadGitHubProfile', {}, () =>
  fetchGitHubJson(profileUrl, GitHubProfile).pipe(
    Effect.match({
      onSuccess: profile =>
        HomePageMessage.SucceededLoadGitHubProfile({ profile }),
      onFailure: () => HomePageMessage.FailedLoadGitHubProfile(),
    }),
  ),
)

export const LoadGitHubContributions = Command.make(
  'LoadGitHubContributions',
  {},
  () =>
    fetchGitHubJson(contributionsUrl, GitHubContributions).pipe(
      Effect.match({
        onSuccess: contributions =>
          HomePageMessage.SucceededLoadGitHubContributions({ contributions }),
        onFailure: () => HomePageMessage.FailedLoadGitHubContributions(),
      }),
    ),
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
