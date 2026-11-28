import { Effect, Option } from 'effect'
import { afterEach, vi } from 'vitest'

import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'

import { sectionRoute } from '../route'
import {
  HomePage,
  LoadGitHubContributions,
  LoadGitHubProfile,
} from './HomePage'
import { HomePageEvents, HomePageMessage } from './HomePageSchema'

const profile = { followers: 7 }
const contributions = { total: { lastYear: 3 }, contributions: [] }

afterEach(() => {
  vi.restoreAllMocks()
})

describe('GitHub card data', () => {
  it.effect('waits for the reader to reach the card before fetching it', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(HomePage, {})
      s.expectNone()
    }),
  )

  it.effect(
    'fetches the card data the first time the reader reaches the card, and only then',
    () =>
      Effect.gen(function* () {
        const s = yield* Story.make(HomePage, {})
        s.send(HomePageMessage.EngagedGitHubPreview())
          .expectExact(LoadGitHubProfile, LoadGitHubContributions)
          .resolve(
            LoadGitHubProfile,
            HomePageMessage.SucceededLoadGitHubProfile({ profile }),
          )
          .resolve(
            LoadGitHubContributions,
            HomePageMessage.SucceededLoadGitHubContributions({ contributions }),
          )
          .send(HomePageMessage.EngagedGitHubPreview())
          .expectNone()
        assert.deepStrictEqual(s.model.gitHubProfile, Option.some(profile))
        assert.deepStrictEqual(
          s.model.gitHubContributions,
          Option.some(contributions),
        )
        assert.isFalse(s.model.gitHubFailed)
      }),
  )

  it.effect('records a failed load so the card can say so', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(HomePage, {})
      s.send(HomePageMessage.EngagedGitHubPreview())
        .resolve(
          LoadGitHubProfile,
          HomePageMessage.SucceededLoadGitHubProfile({ profile }),
        )
        .resolve(
          LoadGitHubContributions,
          HomePageMessage.FailedLoadGitHubContributions(),
        )
      assert.isTrue(s.model.gitHubFailed)
      assert.deepStrictEqual(s.model.gitHubProfile, Option.some(profile))
    }),
  )
})

describe('GitHub requests', () => {
  const respond = (status: number, body: unknown) =>
    vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(body), { status }))

  it.effect('decode the profile', () =>
    Effect.gen(function* () {
      respond(200, { followers: 7, login: 'ignored' })
      assert.deepStrictEqual(
        yield* LoadGitHubProfile.make().effect,
        HomePageMessage.SucceededLoadGitHubProfile({ profile }),
      )
    }),
  )

  it.effect('report an error response as a failure', () =>
    Effect.gen(function* () {
      respond(500, {})
      assert.deepStrictEqual(
        yield* LoadGitHubContributions.make().effect,
        HomePageMessage.FailedLoadGitHubContributions(),
      )
    }),
  )

  it.effect('report a body of the wrong shape as a failure', () =>
    Effect.gen(function* () {
      respond(200, { followers: 'many' })
      assert.deepStrictEqual(
        yield* LoadGitHubProfile.make().effect,
        HomePageMessage.FailedLoadGitHubProfile(),
      )
    }),
  )
})

describe('links on the home page', () => {
  it.effect('ask the app to navigate', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(HomePage, {})
      const route = sectionRoute('lab')
      s.send(HomePageMessage.ClickedInternalLink({ route })).emitted(
        HomePageEvents.RequestedNavigation({ route }),
      )
    }),
  )
})
