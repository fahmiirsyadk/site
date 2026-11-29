import { Effect, Fiber } from 'effect'
import { TestClock } from 'effect/testing'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, vi } from 'vitest'

import { Router } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'

import {
  type AppMessage,
  app,
  applyTheme,
  bootTheme,
  resetContentScroll,
  waitBeforeNavigation,
} from '#ps/Site.App'
import { routeLeaveMilliseconds } from '#ps/Site.Config'
import {
  type Route,
  appRoutes,
  homeRoute,
  postRoute,
  sectionRoute,
} from '#ps/Site.Route'
import { type Navigation } from '#ps/Site.View.Shell'

const thoughtRoute = sectionRoute('thought')
const labRoute = sectionRoute('lab')
const postOnThought = postRoute('thought')('chaotic-pendulum')

const booted = (route: Route = homeRoute) =>
  Effect.map(Story.make(app, { route }), s =>
    s
      .expectExact(bootTheme)
      .resolve(bootTheme, { _tag: 'CompletedBootTheme', theme: 'light' }),
  )

const routeKey = (s: { readonly subscriptions: ReadonlyArray<string> }) => {
  const key = s.subscriptions.find(entry => entry.includes('Router'))
  assert.isDefined(key)
  return key ?? ''
}

const leavingFor = (route: Route, revision: number): Navigation => ({
  _tag: 'Leaving',
  route,
  revision,
})

const mediaMatches = (matches: (query: string) => boolean) => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
    matches: matches(query),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }))
}

const reduceMotion = (reduced: boolean) =>
  mediaMatches(query => reduced && query.includes('reduce'))

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.classList.remove('dark')
})

describe('leaving a page', () => {
  it.effect(
    'a link to another page fades the page out before history changes',
    () =>
      Effect.gen(function* () {
        const s = yield* booted()
        s.send({ _tag: 'RequestedNavigation', route: thoughtRoute })
        assert.deepStrictEqual(s.model.navigation, leavingFor(thoughtRoute, 1))
        assert.deepStrictEqual(s.model.route, homeRoute)

        s.expectExact(
          waitBeforeNavigation.make({ route: thoughtRoute, revision: 1 }),
        )
          .resolve(waitBeforeNavigation, {
            _tag: 'CompletedWaitBeforeNavigation',
            route: thoughtRoute,
            revision: 1,
          })
          .expectExact(Router.push(appRoutes, thoughtRoute))
          .resolve(Router.Push, 'navigated')
          .subscription(routeKey(s), {
            _tag: 'ChangedRoute',
            route: thoughtRoute,
          })
        assert.deepStrictEqual(s.model.route, thoughtRoute)
        assert.deepStrictEqual(s.model.navigation, { _tag: 'Settled' })
        assert.isTrue(s.model.navigated)

        s.expectExact(resetContentScroll).resolve(resetContentScroll, undefined)
      }),
  )

  it.effect(
    'a second click during the fade starts a new wait for its own target',
    () =>
      Effect.gen(function* () {
        const s = yield* booted()
        s.send({ _tag: 'RequestedNavigation', route: thoughtRoute })
          .keepPending(waitBeforeNavigation)
          .send({ _tag: 'RequestedNavigation', route: labRoute })
          .expectExact(
            waitBeforeNavigation.make({ route: thoughtRoute, revision: 1 }),
            waitBeforeNavigation.make({ route: labRoute, revision: 2 }),
          )
        assert.deepStrictEqual(s.model.navigation, leavingFor(labRoute, 2))

        s.resolve(
          waitBeforeNavigation.make({ route: thoughtRoute, revision: 1 }),
          {
            _tag: 'CompletedWaitBeforeNavigation',
            route: thoughtRoute,
            revision: 1,
          },
        ).expectExact(
          waitBeforeNavigation.make({ route: labRoute, revision: 2 }),
        )
        assert.deepStrictEqual(s.model.navigation, leavingFor(labRoute, 2))

        s.resolve(waitBeforeNavigation, {
          _tag: 'CompletedWaitBeforeNavigation',
          route: labRoute,
          revision: 2,
        })
          .expectExact(Router.push(appRoutes, labRoute))
          .resolve(Router.Push, 'navigated')
      }),
  )

  it.effect(
    'back or forward during the fade shows that page, drops the pending link and leaves scrolling to the browser',
    () =>
      Effect.gen(function* () {
        const s = yield* booted()
        s.send({ _tag: 'RequestedNavigation', route: thoughtRoute })
          .keepPending(waitBeforeNavigation)
          .subscription(routeKey(s), { _tag: 'ChangedRoute', route: labRoute })
          .expectExact(waitBeforeNavigation)
        assert.deepStrictEqual(s.model.route, labRoute)
        assert.deepStrictEqual(s.model.navigation, { _tag: 'Settled' })

        s.resolve(waitBeforeNavigation, {
          _tag: 'CompletedWaitBeforeNavigation',
          route: thoughtRoute,
          revision: 1,
        }).expectNone()
      }),
  )

  it.effect(
    'a link to the page already shown changes history at once and cancels a fade',
    () =>
      Effect.gen(function* () {
        const s = yield* booted()
        s.send({ _tag: 'RequestedNavigation', route: thoughtRoute })
          .keepPending(waitBeforeNavigation)
          .send({ _tag: 'RequestedNavigation', route: homeRoute })
        assert.deepStrictEqual(s.model.navigation, { _tag: 'Settled' })

        s.expectExact(
          waitBeforeNavigation,
          Router.push(appRoutes, homeRoute),
          resetContentScroll,
        )
          .resolve(Router.Push, 'navigated')
          .resolve(resetContentScroll, undefined)
          .resolve(waitBeforeNavigation, {
            _tag: 'CompletedWaitBeforeNavigation',
            route: thoughtRoute,
            revision: 1,
          })
          .expectNone()
      }),
  )

  it.effect(
    'a page reached by navigation reveals its post, one loaded directly does not',
    () =>
      Effect.gen(function* () {
        const direct = yield* booted(postOnThought)
        assert.isFalse(direct.model.navigated)

        const s = yield* booted()
        s.subscription(routeKey(s), {
          _tag: 'ChangedRoute',
          route: postOnThought,
        })
        assert.isTrue(s.model.navigated)
      }),
  )
})

describe('the fade before navigating', () => {
  const completed: AppMessage = {
    _tag: 'CompletedWaitBeforeNavigation',
    route: thoughtRoute,
    revision: 1,
  }

  it.effect(`lasts ${routeLeaveMilliseconds} milliseconds`, () =>
    Effect.gen(function* () {
      reduceMotion(false)
      const fiber = yield* Effect.forkChild(
        waitBeforeNavigation.make({ route: thoughtRoute, revision: 1 }).effect,
      )
      yield* TestClock.adjust(routeLeaveMilliseconds - 1)
      assert.isUndefined(fiber.pollUnsafe())
      yield* TestClock.adjust(1)
      assert.deepStrictEqual(yield* Fiber.join(fiber), completed)
    }),
  )

  it.effect('is skipped when the reader prefers reduced motion', () =>
    Effect.gen(function* () {
      reduceMotion(true)
      const result = yield* waitBeforeNavigation.make({
        route: thoughtRoute,
        revision: 1,
      }).effect
      assert.deepStrictEqual(result, completed)
    }),
  )

  it('matches the leaving transition in the stylesheet', () => {
    const styles = readFileSync(join(process.cwd(), 'app/styles.css'), 'utf8')
    const leaving = styles.slice(
      styles.indexOf(".route-content[data-route-motion='leaving'] {"),
    )
    const rule = leaving.slice(0, leaving.indexOf('}'))
    const durations = Array.from(
      rule.matchAll(/(opacity|filter|transform) (\d+)ms/g),
      match => Number(match[2]),
    )
    assert.deepStrictEqual(durations, [
      routeLeaveMilliseconds,
      routeLeaveMilliseconds,
      routeLeaveMilliseconds,
    ])
  })
})

describe('theme', () => {
  it.effect('adopts the theme the reader chose before the page was shown', () =>
    Effect.gen(function* () {
      const s = yield* Story.make(app, { route: homeRoute })
      s.resolve(bootTheme, { _tag: 'CompletedBootTheme', theme: 'dark' })
      assert.strictEqual(s.model.theme, 'dark')
    }),
  )

  it.effect('switches the theme and stores the one it switched to', () =>
    Effect.gen(function* () {
      const s = yield* booted()
      s.send({ _tag: 'ToggledTheme' })
        .expectExact(applyTheme.make({ theme: 'dark' }))
        .resolve(applyTheme, undefined)
      assert.strictEqual(s.model.theme, 'dark')
    }),
  )
})

describe('reading and storing the theme', () => {
  const prefersDark = (dark: boolean) =>
    mediaMatches(query => dark && query.includes('dark'))

  it.effect('uses the stored theme over the system preference', () =>
    Effect.gen(function* () {
      prefersDark(true)
      localStorage.setItem('theme', 'light')
      assert.deepStrictEqual(yield* bootTheme.make().effect, {
        _tag: 'CompletedBootTheme',
        theme: 'light',
      })
    }),
  )

  for (const stored of ['auto', 'Dark', '']) {
    it.effect(
      `follows the system for the stored value ${JSON.stringify(stored)}`,
      () =>
        Effect.gen(function* () {
          prefersDark(true)
          localStorage.setItem('theme', stored)
          assert.deepStrictEqual(yield* bootTheme.make().effect, {
            _tag: 'CompletedBootTheme',
            theme: 'dark',
          })
        }),
    )
  }

  it.effect('falls back to light when storage and matchMedia both fail', () =>
    Effect.gen(function* () {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked')
      })
      vi.spyOn(window, 'matchMedia').mockImplementation(() => {
        throw new Error('missing')
      })
      assert.deepStrictEqual(yield* bootTheme.make().effect, {
        _tag: 'CompletedBootTheme',
        theme: 'light',
      })
    }),
  )

  it.effect('marks the page dark and remembers the choice', () =>
    Effect.gen(function* () {
      yield* applyTheme.make({ theme: 'dark' }).effect
      assert.isTrue(document.documentElement.classList.contains('dark'))
      assert.strictEqual(localStorage.getItem('theme'), 'dark')
      yield* applyTheme.make({ theme: 'light' }).effect
      assert.isFalse(document.documentElement.classList.contains('dark'))
      assert.strictEqual(localStorage.getItem('theme'), 'light')
    }),
  )

  it.effect('still switches the class when storage is blocked', () =>
    Effect.gen(function* () {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked')
      })
      yield* applyTheme.make({ theme: 'dark' }).effect
      assert.isTrue(document.documentElement.classList.contains('dark'))
    }),
  )
})

describe('lab link', () => {
  it.effect('engages while hovered and rests once the page changes', () =>
    Effect.gen(function* () {
      const s = yield* booted()
      s.send({ _tag: 'EnteredLabLink' })
      assert.strictEqual(s.model.labLink, 'Engaged')
      s.subscription(routeKey(s), { _tag: 'ChangedRoute', route: labRoute })
      assert.strictEqual(s.model.labLink, 'Resting')
    }),
  )
})
