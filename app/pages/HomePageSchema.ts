import { Schema } from 'effect'

import { UiSchema } from '@effect/ui'

import { GitHubContributions, GitHubProfile } from '../github.ts'
import { AppRoute } from '../route.ts'

export const HomePageModel = Schema.Struct({
  gitHubProfile: Schema.Option(GitHubProfile),
  gitHubContributions: Schema.Option(GitHubContributions),
  gitHubFailed: Schema.Boolean,
  gitHubRequested: Schema.Boolean,
})
export type HomePageModel = typeof HomePageModel.Type

export const HomePageMessage = UiSchema.TaggedEnum({
  EngagedGitHubPreview: {},
  SucceededLoadGitHubProfile: { profile: GitHubProfile },
  FailedLoadGitHubProfile: {},
  SucceededLoadGitHubContributions: { contributions: GitHubContributions },
  FailedLoadGitHubContributions: {},
  ClickedInternalLink: { route: AppRoute },
})
export type HomePageMessage = typeof HomePageMessage.Type

export const HomePageEvents = UiSchema.TaggedEnum({
  RequestedNavigation: { route: AppRoute },
})
export type HomePageEvents = typeof HomePageEvents.Type
