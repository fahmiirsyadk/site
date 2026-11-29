import { Effect } from 'effect'

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { describe, it } from '@effect/vitest'

import {
  homePage,
  loadGitHubContributions,
  loadGitHubProfile,
} from '#ps/Site.HomePage'
import { postRoute } from '#ps/Site.Route'
import { randomScribble } from '#ps/Site.View.Home'

const gitHubLink = HtmlLocator.role('link', { name: 'GitHub' })

const shown = () =>
  Effect.map(HtmlScene.make(homePage, {}), s => s.expectMount(randomScribble()))

describe('home page', () => {
  it.effect('lists published posts and leaves out drafts', () =>
    Effect.gen(function* () {
      const s = yield* shown()
      s.expect(Locator.text('Reconstruct', { exact: false }))
        .toExist()
        .expect(Locator.text('Chaotic pendulum', { exact: false }))
        .toExist()
        .expect(
          Locator.text('Everyone Is Narcissistic Today', { exact: false }),
        )
        .toBeAbsent()
    }),
  )

  it.effect(
    'fetches GitHub activity once the reader reaches the card, and says so when it fails',
    () =>
      Effect.gen(function* () {
        const s = yield* shown()
        s.focus(gitHubLink)
          .expectExact(loadGitHubProfile, loadGitHubContributions)
          .resolve(loadGitHubProfile, { _tag: 'FailedLoadGitHubProfile' })
          .resolve(loadGitHubContributions, {
            _tag: 'FailedLoadGitHubContributions',
          })
          .expect(Locator.text('GitHub activity is unavailable.'))
          .toExist()
      }),
  )

  it.effect('a link to a post asks the app to navigate', () =>
    Effect.gen(function* () {
      const s = yield* shown()
      s.click(HtmlLocator.role('link', { name: /Chaotic pendulum/ })).emitted({
        _tag: 'RequestedNavigation',
        route: postRoute('thought')('chaotic-pendulum'),
      })
    }),
  )
})
