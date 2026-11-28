import { Option, Schema } from 'effect'
import { describe, expect, test } from 'vitest'

import { GitHubContributions, GitHubProfile, type GitHubStatus } from './github'

import { statusOf } from '#ps/Site.GitHub'

const profile = Option.some(GitHubProfile.make({ followers: 7 }))

const contributionsWith = (levels: ReadonlyArray<number>) =>
  GitHubContributions.make({
    total: { lastYear: 1234 },
    contributions: levels.map(level => ({ level })),
  })

const contributions = Option.some(
  contributionsWith(Array.from({ length: 60 }, (_, index) => index % 5)),
)

const tagOf = (status: GitHubStatus): string => status._tag

describe('GitHub card status', () => {
  test('is loading while either response is still missing', () => {
    expect(tagOf(statusOf(profile, Option.none(), false))).toBe('Loading')
    expect(tagOf(statusOf(Option.none(), contributions, false))).toBe('Loading')
  })

  test('has failed when a response failed before the other arrived', () => {
    expect(tagOf(statusOf(profile, Option.none(), true))).toBe('Failed')
  })

  test('is ready once both responses have arrived', () => {
    expect(tagOf(statusOf(profile, contributions, false))).toBe('Ready')
  })

  test('shows the last 56 days of contribution levels with the totals', () => {
    const status = statusOf(profile, contributions, false)

    expect(status).toEqual({
      _tag: 'Ready',
      activity: {
        contributions: 1234,
        followers: 7,
        levels: Array.from({ length: 56 }, (_, index) => (index + 4) % 5),
      },
    })
  })

  test('rejects a contributions response without its yearly total', () => {
    expect(
      Option.isNone(
        Schema.decodeUnknownOption(GitHubContributions)({
          contributions: [{ level: 1 }],
        }),
      ),
    ).toBe(true)
  })
})
