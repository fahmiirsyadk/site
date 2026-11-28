import { Option, Schema } from 'effect'

import { UiSchema } from '@effect/ui'

import * as GitHubPs from '../ps/output/Site.GitHub/index.js'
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

export const GitHubStatus = UiSchema.TaggedEnum({
  Loading: {},
  Failed: {},
  Ready: { activity: GitHubActivity },
})
export type GitHubStatus = typeof GitHubStatus.Type

// Implementasinya ditulis di PureScript (ps/src/Site/GitHub.purs). Anotasi di bawah
// adalah kontraknya: tsc menolak bila tipe hasil generator (ps/output/*/index.d.ts)
// tidak cocok dengan API yang dipakai modul lain.
export const statusOf: (
  profile: Option.Option<GitHubProfile>,
  contributions: Option.Option<GitHubContributions>,
  failed: boolean,
) => GitHubStatus = GitHubPs.statusOf
