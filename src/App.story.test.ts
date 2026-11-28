import { Effect, Fiber } from 'effect'
import { TestClock } from 'effect/testing'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, vi } from 'vitest'

import { Router } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { assert, describe, it } from '@effect/vitest'

import {
  App,
  ApplyTheme,
  BootTheme,
  ResetContentScroll,
  WaitBeforeNavigation,
} from './App'
import { routeLeaveMilliseconds } from './config'
import { AppMessage } from './message'
import { Navigation } from './navigation'
import { AppRoute, homeRoute, postRoute, sectionRoute } from './route'

const thoughtRoute = sectionRoute('thought')
const labRoute = sectionRoute('lab')
const postOnThought = postRoute('thought', 'chaotic-pendulum')

// App mulai dengan BootTheme; setiap story menyelesaikannya dulu.
const booted = (route: AppRoute = homeRoute) =>
  Effect.map(Story.make(App, { route }), s =>
    s
      .expectExact(BootTheme)
      .resolve(BootTheme, AppMessage.CompletedBootTheme({ theme: 'light' })),
  )

const routeKey = (s: { readonly subscriptions: ReadonlyArray<string> }) => {
  const key = s.subscriptions.find(entry => entry.includes('Router'))
  assert.isDefined(key)
  return key ?? ''
}

const leavingFor = (route: AppRoute, revision: number) =>
  Navigation.Leaving({ route, revision })

// matchMedia dengan hasil `matches` per query.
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
        s.send(AppMessage.RequestedNavigation({ route: thoughtRoute }))
        assert.deepStrictEqual(s.model.navigation, leavingFor(thoughtRoute, 1))
        assert.deepStrictEqual(s.model.route, homeRoute)

        s.expectExact(
          WaitBeforeNavigation.make({ route: thoughtRoute, revision: 1 }),
        )
          .resolve(
            WaitBeforeNavigation,
            AppMessage.CompletedWaitBeforeNavigation({
              route: thoughtRoute,
              revision: 1,
            }),
          )
          .expectExact(Router.push(AppRoute, thoughtRoute))
          .resolve(Router.Push, 'navigated')
          .subscription(
            routeKey(s),
            AppMessage.ChangedRoute({ route: thoughtRoute }),
          )
        assert.deepStrictEqual(s.model.route, thoughtRoute)
        assert.deepStrictEqual(s.model.navigation, Navigation.Settled())
        assert.isTrue(s.model.navigated)

        // Halaman baru dimulai dari atas.
        s.expectExact(ResetContentScroll).resolve(ResetContentScroll, undefined)
      }),
  )

  it.effect(
    'a second click during the fade starts a new wait for its own target',
    () =>
      Effect.gen(function* () {
        const s = yield* booted()
        s.send(AppMessage.RequestedNavigation({ route: thoughtRoute }))
          .keepPending(WaitBeforeNavigation)
          .send(AppMessage.RequestedNavigation({ route: labRoute }))
          .expectExact(
            WaitBeforeNavigation.make({ route: thoughtRoute, revision: 1 }),
            WaitBeforeNavigation.make({ route: labRoute, revision: 2 }),
          )
        assert.deepStrictEqual(s.model.navigation, leavingFor(labRoute, 2))

        // Wait milik klik pertama sudah basi: tidak ada yang berubah.
        s.resolve(
          WaitBeforeNavigation.make({ route: thoughtRoute, revision: 1 }),
          AppMessage.CompletedWaitBeforeNavigation({
            route: thoughtRoute,
            revision: 1,
          }),
        ).expectExact(
          WaitBeforeNavigation.make({ route: labRoute, revision: 2 }),
        )
        assert.deepStrictEqual(s.model.navigation, leavingFor(labRoute, 2))

        s.resolve(
          WaitBeforeNavigation,
          AppMessage.CompletedWaitBeforeNavigation({
            route: labRoute,
            revision: 2,
          }),
        )
          .expectExact(Router.push(AppRoute, labRoute))
          .resolve(Router.Push, 'navigated')
      }),
  )

  it.effect(
    'back or forward during the fade shows that page, drops the pending link and leaves scrolling to the browser',
    () =>
      Effect.gen(function* () {
        const s = yield* booted()
        s.send(AppMessage.RequestedNavigation({ route: thoughtRoute }))
          .keepPending(WaitBeforeNavigation)
          .subscription(
            routeKey(s),
            AppMessage.ChangedRoute({ route: labRoute }),
          )
          .expectExact(WaitBeforeNavigation)
        assert.deepStrictEqual(s.model.route, labRoute)
        assert.deepStrictEqual(s.model.navigation, Navigation.Settled())

        s.resolve(
          WaitBeforeNavigation,
          AppMessage.CompletedWaitBeforeNavigation({
            route: thoughtRoute,
            revision: 1,
          }),
        ).expectNone()
      }),
  )

  it.effect(
    'a link to the page already shown changes history at once and cancels a fade',
    () =>
      Effect.gen(function* () {
        const s = yield* booted()
        s.send(AppMessage.RequestedNavigation({ route: thoughtRoute }))
          .keepPending(WaitBeforeNavigation)
          .send(AppMessage.RequestedNavigation({ route: homeRoute }))
        assert.deepStrictEqual(s.model.navigation, Navigation.Settled())

        s.expectExact(
          WaitBeforeNavigation,
          Router.push(AppRoute, homeRoute),
          ResetContentScroll,
        )
          .resolve(Router.Push, 'navigated')
          .resolve(ResetContentScroll, undefined)
          .resolve(
            WaitBeforeNavigation,
            AppMessage.CompletedWaitBeforeNavigation({
              route: thoughtRoute,
              revision: 1,
            }),
          )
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
        s.subscription(
          routeKey(s),
          AppMessage.ChangedRoute({ route: postOnThought }),
        )
        assert.isTrue(s.model.navigated)
      }),
  )
})

describe('the fade before navigating', () => {
  const completed = AppMessage.CompletedWaitBeforeNavigation({
    route: thoughtRoute,
    revision: 1,
  })

  it.effect(`lasts ${routeLeaveMilliseconds} milliseconds`, () =>
    Effect.gen(function* () {
      reduceMotion(false)
      const fiber = yield* Effect.forkChild(
        WaitBeforeNavigation.make({ route: thoughtRoute, revision: 1 }).effect,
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
      const result = yield* WaitBeforeNavigation.make({
        route: thoughtRoute,
        revision: 1,
      }).effect
      assert.deepStrictEqual(result, completed)
    }),
  )

  it('matches the leaving transition in the stylesheet', () => {
    const styles = readFileSync(join(process.cwd(), 'src/styles.css'), 'utf8')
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
      const s = yield* Story.make(App, { route: homeRoute })
      s.resolve(BootTheme, AppMessage.CompletedBootTheme({ theme: 'dark' }))
      assert.strictEqual(s.model.theme, 'dark')
    }),
  )

  it.effect('switches the theme and stores the one it switched to', () =>
    Effect.gen(function* () {
      const s = yield* booted()
      s.send(AppMessage.ToggledTheme())
        .expectExact(ApplyTheme.make({ theme: 'dark' }))
        .resolve(ApplyTheme, undefined)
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
      assert.deepStrictEqual(
        yield* BootTheme.make().effect,
        AppMessage.CompletedBootTheme({ theme: 'light' }),
      )
    }),
  )

  for (const stored of ['auto', 'Dark', '']) {
    it.effect(
      `follows the system for the stored value ${JSON.stringify(stored)}`,
      () =>
        Effect.gen(function* () {
          prefersDark(true)
          localStorage.setItem('theme', stored)
          assert.deepStrictEqual(
            yield* BootTheme.make().effect,
            AppMessage.CompletedBootTheme({ theme: 'dark' }),
          )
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
      assert.deepStrictEqual(
        yield* BootTheme.make().effect,
        AppMessage.CompletedBootTheme({ theme: 'light' }),
      )
    }),
  )

  it.effect('marks the page dark and remembers the choice', () =>
    Effect.gen(function* () {
      yield* ApplyTheme.make({ theme: 'dark' }).effect
      assert.isTrue(document.documentElement.classList.contains('dark'))
      assert.strictEqual(localStorage.getItem('theme'), 'dark')
      yield* ApplyTheme.make({ theme: 'light' }).effect
      assert.isFalse(document.documentElement.classList.contains('dark'))
      assert.strictEqual(localStorage.getItem('theme'), 'light')
    }),
  )

  it.effect('still switches the class when storage is blocked', () =>
    Effect.gen(function* () {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked')
      })
      yield* ApplyTheme.make({ theme: 'dark' }).effect
      assert.isTrue(document.documentElement.classList.contains('dark'))
    }),
  )
})

describe('lab link', () => {
  it.effect('engages while hovered and rests once the page changes', () =>
    Effect.gen(function* () {
      const s = yield* booted()
      s.send(AppMessage.EnteredLabLink())
      assert.strictEqual(s.model.labLink, 'Engaged')
      s.subscription(routeKey(s), AppMessage.ChangedRoute({ route: labRoute }))
      assert.strictEqual(s.model.labLink, 'Resting')
    }),
  )
})
