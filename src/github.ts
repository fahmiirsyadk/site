import { Option, Schema } from 'effect'
import { defineTaggedUnion } from 'foldkit/schema'

import { githubUsername } from './config'

export const profileUrl = `https://api.github.com/users/${githubUsername}`

export const contributionsUrl = `https://github-contributions-api.jogruber.de/v4/${githubUsername}?y=last`

export const GitHubProfile = Schema.Struct({
  followers: Schema.Number,
})
export type GitHubProfile = typeof GitHubProfile.Type

export const GitHubContributions = Schema.Struct({
  total: Schema.Struct({ lastYear: Schema.Number }),
  contributions: Schema.Array(Schema.Struct({ level: Schema.Number })),
})
export type GitHubContributions = typeof GitHubContributions.Type

export const GitHubActivity = Schema.Struct({
  contributions: Schema.Number,
  followers: Schema.Number,
  levels: Schema.Array(Schema.Number),
})
export type GitHubActivity = typeof GitHubActivity.Type

export const GitHubStatus = defineTaggedUnion({
  Loading: {},
  Failed: {},
  Ready: { activity: GitHubActivity },
})
export type GitHubStatus = typeof GitHubStatus.Type

const recentSquares = 56

const activityOf = (
  profile: GitHubProfile,
  contributions: GitHubContributions,
): GitHubActivity => {
  const levels = contributions.contributions.map(day => day.level)
  return {
    contributions: contributions.total.lastYear,
    followers: profile.followers,
    levels: levels.slice(Math.max(0, levels.length - recentSquares)),
  }
}

export const statusOf = (
  profile: Option.Option<GitHubProfile>,
  contributions: Option.Option<GitHubContributions>,
  failed: boolean,
): GitHubStatus =>
  Option.match(Option.all([profile, contributions]), {
    onNone: () => (failed ? GitHubStatus.Failed() : GitHubStatus.Loading()),
    onSome: ([loadedProfile, loadedContributions]) =>
      GitHubStatus.Ready({
        activity: activityOf(loadedProfile, loadedContributions),
      }),
  })
