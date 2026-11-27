import { Schema } from 'effect'
import { defineMessageUnion } from 'foldkit/message'
import { UrlRequest } from 'foldkit/navigation'
import { Url } from 'foldkit/url'

import { GitHubContributions, GitHubProfile } from './github'
import { ProgressCommand, ReadingProgress } from './reading'
import { Theme } from './theme'

export const Message = defineMessageUnion({
  ClickedLink: { request: UrlRequest },
  ChangedUrl: { url: Url },
  CompletedNavigateInternal: { url: Url },
  CompletedWaitBeforeNavigation: { url: Url, revision: Schema.Int },
  CompletedLoadExternal: {},
  CompletedDitherImages: {},
  ElapsedPostSliceInterval: {},
  CompletedSeaFooter: {},
  CompletedHollowMark: {},
  CompletedRandomScribble: {},
  EnteredLabLink: {},
  LeftLabLink: {},
  CompletedScrollToTarget: {},
  CompletedSyncHead: {},
  UpdatedReadingProgress: { progress: ReadingProgress },
  PressedReadingProgressKey: { command: ProgressCommand },
  ClickedReadingTick: { percent: Schema.Int },
  CompletedScrollToReadingProgress: {},
  ClickedCopyLink: {},
  SucceededCopyLink: { revision: Schema.Int },
  FailedCopyLink: { revision: Schema.Int },
  CompletedWaitBeforeCopyReset: { revision: Schema.Int },
  SucceededLoadPost: { slug: Schema.String },
  FailedLoadPost: { slug: Schema.String },
  CompletedBootTheme: { theme: Theme },
  ToggledTheme: {},
  CompletedApplyTheme: {},
  EngagedGitHubPreview: {},
  SucceededLoadGitHubProfile: { profile: GitHubProfile },
  FailedLoadGitHubProfile: {},
  SucceededLoadGitHubContributions: { contributions: GitHubContributions },
  FailedLoadGitHubContributions: {},
})

export type Message = typeof Message.Type
