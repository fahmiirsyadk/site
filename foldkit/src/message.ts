import { Schema } from 'effect'
import { defineMessageUnion } from 'foldkit/message'
import { UrlRequest } from 'foldkit/navigation'
import { Url } from 'foldkit/url'

import { GitHubContributions, GitHubProfile } from './github'
import { Theme } from './theme'

export const Message = defineMessageUnion({
  ClickedLink: { request: UrlRequest },
  ChangedUrl: { url: Url },
  CompletedNavigateInternal: { url: Url },
  CompletedLoadExternal: {},
  CompletedDitherImages: {},
  CompletedScrollToTarget: {},
  CompletedSyncHead: {},
  SucceededLoadPost: { slug: Schema.String },
  FailedLoadPost: { slug: Schema.String },
  CompletedBootTheme: { theme: Theme },
  ToggledTheme: {},
  CompletedApplyTheme: {},
  SucceededLoadGitHubProfile: { profile: GitHubProfile },
  FailedLoadGitHubProfile: {},
  SucceededLoadGitHubContributions: { contributions: GitHubContributions },
  FailedLoadGitHubContributions: {},
})

export type Message = typeof Message.Type
