import { Effect } from 'effect'

import { Router } from '@effect/ui'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { describe, it } from '@effect/vitest'

import { App, BootTheme, WaitBeforeNavigation } from './App'
import { AppMessage } from './message'
import { HomePage } from './pages/HomePage'
import { HomePageEvents } from './pages/HomePageSchema'
import { AppRoute, homeRoute, postRoute, sectionRoute } from './route'
import { Theme } from './theme'
import { DrawHollowMark, DrawSeaFooter } from './view/shell'

const thoughtRoute = sectionRoute('thought')
const labRoute = sectionRoute('lab')

const seaFooter = Locator.attr('id', 'sea-footer')
const hollowMark = Locator.attr('data-hollow')
const pageView = Locator.attr('id', 'page-view')
const labLink = HtmlLocator.role('link', { name: 'lab' })

// App dengan shell: tema sudah dibaca dan kedua gambar shell sudah jalan.
const shown = (route: AppRoute = homeRoute, theme: Theme = 'light') =>
  Effect.map(HtmlScene.make(App, { route }), s =>
    s
      .resolve(BootTheme, AppMessage.CompletedBootTheme({ theme }))
      .expectMount(DrawSeaFooter())
      .expectMount(DrawHollowMark()),
  )

describe('section page', () => {
  it.effect(
    'lists the published posts of thought and not those of lab or drafts',
    () =>
      Effect.gen(function* () {
        const s = yield* shown(thoughtRoute)
        s.expect(HtmlLocator.role('heading', { name: 'thought', level: 1 }))
          .toExist()
          .expect(Locator.text('Chaotic pendulum', { exact: false }))
          .toExist()
          .expect(Locator.text('Reconstruct', { exact: false }))
          .toBeAbsent()
          .expect(
            Locator.text('Everyone Is Narcissistic Today', { exact: false }),
          )
          .toBeAbsent()
      }),
  )

  it.effect('lists the lab posts under lab', () =>
    Effect.gen(function* () {
      const s = yield* shown(labRoute)
      s.expect(HtmlLocator.role('heading', { name: 'lab', level: 1 }))
        .toExist()
        .expect(Locator.text('Reconstruct', { exact: false }))
        .toExist()
        .expect(Locator.text('Chaotic pendulum', { exact: false }))
        .toBeAbsent()
    }),
  )

  it.effect(
    'marks the navigation link of its own section as the current page',
    () =>
      Effect.gen(function* () {
        const s = yield* shown(labRoute)
        s.expect(labLink)
          .toHaveAttribute('aria-current', 'page')
          .expect(HtmlLocator.role('link', { name: 'thought' }))
          .toHaveAttribute('aria-current', 'false')
      }),
  )

  it.effect('links without a trailing slash', () =>
    Effect.gen(function* () {
      const s = yield* shown(labRoute)
      s.expect(HtmlLocator.role('link', { name: 'thought' })).toHaveAttribute(
        'href',
        '/thought',
      )
    }),
  )
})

describe('header', () => {
  it.effect('offers the theme that the toggle switches to', () =>
    Effect.gen(function* () {
      const s = yield* shown()
      s.expect(HtmlLocator.role('button', { name: 'Use dark theme' })).toExist()
    }),
  )

  it.effect('offers the light theme once the dark theme is shown', () =>
    Effect.gen(function* () {
      const s = yield* shown(homeRoute, 'dark')
      s.expect(
        HtmlLocator.role('button', { name: 'Use light theme' }),
      ).toExist()
    }),
  )
})

describe('pages without the shell', () => {
  it.effect(
    'an unknown path shows the not-found view with the path and a way back',
    () =>
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(App, {
          route: AppRoute.NotFound({ params: { '*': 'about' } }),
        })
        s.resolve(BootTheme, AppMessage.CompletedBootTheme({ theme: 'light' }))
          .expect(Locator.text('Not found'))
          .toExist()
          .expect(Locator.text('/about'))
          .toExist()
          .expect(HtmlLocator.role('link', { name: 'Back to the start' }))
          .toHaveAttribute('href', '/')
          .expect(seaFooter)
          .toBeAbsent()
          .expect(hollowMark)
          .toBeAbsent()
      }),
  )

  it.effect('a post that is not published in that section is not found', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(App, {
        route: postRoute('lab', 'chaotic-pendulum'),
      })
      s.resolve(BootTheme, AppMessage.CompletedBootTheme({ theme: 'light' }))
        .expect(Locator.text('Not found'))
        .toExist()
        .expect(Locator.text('/lab/chaotic-pendulum'))
        .toExist()
    }),
  )

  it.effect('a draft has no address of its own', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(App, {
        route: postRoute('thought', 'everyone-is-narcissistic-today'),
      })
      s.resolve(BootTheme, AppMessage.CompletedBootTheme({ theme: 'light' }))
        .expect(Locator.text('Not found'))
        .toExist()
        .expect(Locator.text('/thought/everyone-is-narcissistic-today'))
        .toExist()
    }),
  )
})

describe('sea footer and hollow mark', () => {
  it.effect('engage while the lab link is hovered or focused', () =>
    Effect.gen(function* () {
      const s = yield* shown()
      s.expect(seaFooter)
        .toHaveAttribute('data-lab-interaction', 'idle')
        .expect(hollowMark)
        .toHaveAttribute('data-hollow', 'starting')
        .expect(hollowMark)
        .toHaveAttribute('data-lab-interaction', 'idle')
        .fire(labLink, 'mouseenter')
        .expect(seaFooter)
        .toHaveAttribute('data-lab-interaction', 'hovered')
        .expect(hollowMark)
        .toHaveAttribute('data-lab-interaction', 'hovered')
        .fire(labLink, 'mouseleave')
        .expect(seaFooter)
        .toHaveAttribute('data-lab-interaction', 'idle')
        .focus(labLink)
        .expect(seaFooter)
        .toHaveAttribute('data-lab-interaction', 'hovered')
        .blur(labLink)
        .expect(hollowMark)
        .toHaveAttribute('data-lab-interaction', 'idle')
    }),
  )

  it.effect('stay engaged on the lab section without the link', () =>
    Effect.gen(function* () {
      const s = yield* shown(labRoute)
      s.expect(seaFooter)
        .toHaveAttribute('data-lab-interaction', 'hovered')
        .blur(labLink)
        .expect(seaFooter)
        .toHaveAttribute('data-lab-interaction', 'hovered')
    }),
  )
})

describe('route motion', () => {
  it.effect('the page is at rest when nothing is being followed', () =>
    Effect.gen(function* () {
      const s = yield* shown()
      s.expect(pageView).toHaveAttribute('data-route-motion', 'idle')
    }),
  )

  it.effect('a link from the home page fades the page out', () =>
    Effect.gen(function* () {
      const s = yield* shown()
      s.childEmit(
        HomePage,
        HomePageEvents.RequestedNavigation({ route: thoughtRoute }),
      )
        .expect(pageView)
        .toHaveAttribute('data-route-motion', 'leaving')
        .resolve(
          WaitBeforeNavigation,
          AppMessage.CompletedWaitBeforeNavigation({
            route: thoughtRoute,
            revision: 1,
          }),
        )
        .resolve(Router.Push, 'navigated')
    }),
  )
})
