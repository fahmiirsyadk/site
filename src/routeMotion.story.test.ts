import { Effect, Option } from 'effect'
import { UrlRequest } from 'foldkit/navigation'
import { Command, given, message, model, story } from 'foldkit/story'
import { fromString as parseUrl } from 'foldkit/url'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { routeLeaveMilliseconds } from './config'
import {
  NavigateInternal,
  ScrollTarget,
  ScrollToTarget,
  SyncHead,
  WaitBeforeNavigation,
  initialModel,
  update,
} from './main'
import { Message } from './message'
import { Navigation } from './navigation'
import { AppRoute } from './route'

const urlFor = (path: string) =>
  Option.getOrThrow(parseUrl(`https://faah.me${path}`))

const homeModel = initialModel(AppRoute.Home())
const thoughtUrl = urlFor('/thought/')
const labUrl = urlFor('/lab/')
const thoughtRoute = AppRoute.Section({ section: 'thought' })
const labRoute = AppRoute.Section({ section: 'lab' })

const leavingFor = (url: ReturnType<typeof urlFor>, revision: number) => ({
  ...homeModel,
  navigation: Navigation.Leaving({ url, revision }),
  navigationRevision: revision,
})

const resolvedScroll = (target: ScrollTarget) =>
  Command.resolve(ScrollToTarget({ target }), Message.CompletedScrollToTarget())

const click = (url: ReturnType<typeof urlFor>) =>
  message(Message.ClickedLink({ request: UrlRequest.Internal({ url }) }))

const staleWait = message(
  Message.CompletedWaitBeforeNavigation({ url: thoughtUrl, revision: 1 }),
)

const isLeaving = (navigation: Navigation): boolean =>
  Navigation.match(navigation, {
    Settled: () => false,
    Leaving: () => true,
  })

const reduceMotion = (reduce: boolean): void => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }))
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('leaving a page', () => {
  test('a link to another page fades the page out before history changes', () => {
    story(
      update,
      given(homeModel),
      click(thoughtUrl),
      model(current => {
        expect(isLeaving(current.navigation)).toBe(true)
        expect(current.route).toEqual(AppRoute.Home())
      }),
      Command.expectExact(
        WaitBeforeNavigation({ url: thoughtUrl, revision: 1 }),
      ),
      Command.resolve(
        WaitBeforeNavigation({ url: thoughtUrl, revision: 1 }),
        Message.CompletedWaitBeforeNavigation({ url: thoughtUrl, revision: 1 }),
      ),
      Command.expectExact(NavigateInternal({ url: thoughtUrl })),
      Command.resolve(
        NavigateInternal({ url: thoughtUrl }),
        Message.CompletedNavigateInternal({ url: thoughtUrl }),
      ),
      Command.resolve(
        SyncHead({ route: thoughtRoute }),
        Message.CompletedSyncHead(),
      ),
      resolvedScroll(ScrollTarget.Top()),
      model(current => {
        expect(current.route).toEqual(thoughtRoute)
        expect(isLeaving(current.navigation)).toBe(false)
      }),
    )
  })

  test('a second click during the fade starts a new wait for its own target', () => {
    story(
      update,
      given(leavingFor(thoughtUrl, 1)),
      click(labUrl),
      Command.expectExact(WaitBeforeNavigation({ url: labUrl, revision: 2 })),
      Command.resolve(
        WaitBeforeNavigation({ url: labUrl, revision: 2 }),
        Message.CompletedWaitBeforeNavigation({ url: labUrl, revision: 2 }),
      ),
      Command.expectExact(NavigateInternal({ url: labUrl })),
      Command.resolve(
        NavigateInternal({ url: labUrl }),
        Message.CompletedNavigateInternal({ url: labUrl }),
      ),
      Command.resolve(
        SyncHead({ route: labRoute }),
        Message.CompletedSyncHead(),
      ),
      resolvedScroll(ScrollTarget.Top()),
    )
  })

  test('a wait for a superseded click changes nothing', () => {
    story(
      update,
      given(leavingFor(labUrl, 2)),
      staleWait,
      Command.expectNone(),
      model(current => {
        expect(current.navigation).toEqual(
          Navigation.Leaving({ url: labUrl, revision: 2 }),
        )
      }),
    )
  })

  test('back or forward during the fade shows that page and drops the pending link', () => {
    story(
      update,
      given(leavingFor(thoughtUrl, 1)),
      message(Message.ChangedUrl({ url: labUrl })),
      model(current => {
        expect(isLeaving(current.navigation)).toBe(false)
        expect(current.route).toEqual(labRoute)
      }),
      Command.resolve(
        SyncHead({ route: labRoute }),
        Message.CompletedSyncHead(),
      ),
      staleWait,
      Command.expectNone(),
    )
  })

  test('a link to the page already shown changes history at once and cancels a fade', () => {
    const fragmentUrl = urlFor('/#contact')
    story(
      update,
      given(leavingFor(thoughtUrl, 1)),
      click(fragmentUrl),
      model(current => {
        expect(isLeaving(current.navigation)).toBe(false)
      }),
      Command.expectExact(NavigateInternal({ url: fragmentUrl })),
      Command.resolve(
        NavigateInternal({ url: fragmentUrl }),
        Message.CompletedNavigateInternal({ url: fragmentUrl }),
      ),
      Command.resolve(
        SyncHead({ route: AppRoute.Home() }),
        Message.CompletedSyncHead(),
      ),
      resolvedScroll(ScrollTarget.Fragment({ id: 'contact' })),
      staleWait,
      Command.expectNone(),
    )
  })
})

describe('the fade before navigating', () => {
  test(`lasts ${routeLeaveMilliseconds} milliseconds`, async () => {
    reduceMotion(false)
    vi.useFakeTimers()
    const state = { done: false }
    const running = Effect.runPromise(
      WaitBeforeNavigation({ url: thoughtUrl, revision: 1 }).effect,
    ).then(result => {
      state.done = true
      return result
    })
    await vi.advanceTimersByTimeAsync(routeLeaveMilliseconds - 1)
    expect(state.done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await running).toEqual(
      Message.CompletedWaitBeforeNavigation({ url: thoughtUrl, revision: 1 }),
    )
  })

  test('is skipped when the reader prefers reduced motion', async () => {
    reduceMotion(true)
    vi.useFakeTimers()
    const result = await Effect.runPromise(
      WaitBeforeNavigation({ url: thoughtUrl, revision: 1 }).effect,
    )
    expect(result).toEqual(
      Message.CompletedWaitBeforeNavigation({ url: thoughtUrl, revision: 1 }),
    )
  })

  test('matches the leaving transition in the stylesheet', () => {
    const styles = readFileSync(join(process.cwd(), 'src/styles.css'), 'utf8')
    const leaving = styles.slice(
      styles.indexOf(".route-content[data-route-motion='leaving'] {"),
    )
    const rule = leaving.slice(0, leaving.indexOf('}'))
    const durations = Array.from(
      rule.matchAll(/(opacity|filter|transform) (\d+)ms/g),
      match => Number(match[2]),
    )
    expect(durations).toEqual([
      routeLeaveMilliseconds,
      routeLeaveMilliseconds,
      routeLeaveMilliseconds,
    ])
  })
})
