import { Effect, Option, Schema } from 'effect'

import { Command, Router } from '@effect/ui'
import { Html } from '@effect/ui/html'

import {
  contentScrollSelector,
  darkClassName,
  prefersDarkQuery,
  routeLeaveMilliseconds,
  themeStorageKey,
} from './config.ts'
import { findPost } from './content.ts'
import { reducedMotionQuery } from './dither/contract.ts'
import { headEntries } from './head.ts'
import { AppMessage } from './message.ts'
import { AppModel } from './model.ts'
import { Navigation } from './navigation.ts'
import { HomePage } from './pages/HomePage.ts'
import { PostPage } from './pages/PostPage.ts'
import { afterPaint } from './paint.ts'
import { AppRoute, notFoundPathOf } from './route.ts'
import { Theme, decodeTheme, toggleTheme } from './theme.ts'
import { SectionView } from './view/section.ts'
import { NotFoundBody, StandardBody } from './view/shell.ts'

// COMMAND

const prefersReducedMotion: Effect.Effect<boolean> = Effect.try(
  () => window.matchMedia(reducedMotionQuery).matches,
).pipe(Effect.catch(() => Effect.succeed(false)))

export const WaitBeforeNavigation = Command.make(
  'WaitBeforeNavigation',
  { args: { route: AppRoute, revision: Schema.Int } },
  ({ route, revision }) =>
    prefersReducedMotion.pipe(
      Effect.flatMap(reduced =>
        reduced ? Effect.void : Effect.sleep(routeLeaveMilliseconds),
      ),
      Effect.as(AppMessage.CompletedWaitBeforeNavigation({ route, revision })),
    ),
)

// Halaman di-scroll di #content-scroll, bukan di window, jadi kembali ke atas
// setelah link diikuti dikerjakan di sini. Hash ditangani BrowserRouter.
export const ResetContentScroll = Command.make('ResetContentScroll', {}, () =>
  afterPaint.pipe(
    Effect.andThen(
      Effect.sync(() => {
        document
          .querySelector<HTMLElement>(contentScrollSelector)
          ?.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      }),
    ),
  ),
)

const storedTheme: Effect.Effect<Option.Option<Theme>> = Effect.try(() =>
  localStorage.getItem(themeStorageKey),
).pipe(
  Effect.map(value => Option.flatMap(Option.fromNullishOr(value), decodeTheme)),
  Effect.catch(() => Effect.succeed(Option.none<Theme>())),
)

const systemPrefersDark: Effect.Effect<boolean> = Effect.try(
  () => window.matchMedia(prefersDarkQuery).matches,
).pipe(Effect.catch(() => Effect.succeed(false)))

export const BootTheme = Command.make('BootTheme', {}, () =>
  storedTheme.pipe(
    Effect.flatMap(stored =>
      Option.match(stored, {
        onSome: theme => Effect.succeed(theme),
        onNone: () =>
          systemPrefersDark.pipe(
            Effect.map((dark): Theme => (dark ? 'dark' : 'light')),
          ),
      }),
    ),
    Effect.map(theme => AppMessage.CompletedBootTheme({ theme })),
  ),
)

export const ApplyTheme = Command.make(
  'ApplyTheme',
  { args: { theme: Theme } },
  ({ theme }) =>
    Effect.sync(() => {
      document.documentElement.classList.toggle(darkClassName, theme === 'dark')
    }).pipe(
      Effect.andThen(
        Effect.try(() => localStorage.setItem(themeStorageKey, theme)).pipe(
          Effect.catch(() => Effect.void),
        ),
      ),
    ),
)

const pushRoute = (route: AppRoute) =>
  Router.push(AppRoute, route).pipe(Command.asNoop)

// COMPONENT

const isSameRoute = Schema.toEquivalence(AppRoute)

const requestedNavigation = (route: AppRoute) =>
  AppMessage.RequestedNavigation({ route })

export const App = Html.component({
  name: 'App',
  props: Schema.Struct({ route: AppRoute }),
  model: AppModel,
  message: AppMessage,
  restore: model => ({
    ...model,
    navigation: Navigation.Settled(),
    labLink: 'Resting' as const,
  }),
}).make({
  init: $ =>
    $.set({
      route: $.props.route,
      theme: 'light',
      labLink: 'Resting',
      navigation: Navigation.Settled(),
      navigationRevision: 0,
      navigated: false,
    }).run(BootTheme.make()),
  update: {
    ChangedRoute: ($, { route }) => {
      // Hanya route dari link yang sedang diikuti yang mulai dari atas. Back
      // atau forward di tengah fade menyerahkan scroll ke browser.
      const followed = Navigation.match($.model.navigation, {
        Settled: () => false,
        Leaving: leaving => isSameRoute(leaving.route, route),
      })
      const routed = $.evolve({
        route,
        labLink: 'Resting',
        navigation: Navigation.Settled(),
        navigationRevision: revision => revision + 1,
        navigated: true,
      })
      return followed
        ? routed.run(ResetContentScroll.make().pipe(Command.asNoop))
        : routed
    },
    RequestedNavigation: ($, { route }) => {
      const revision = $.model.navigationRevision + 1
      return isSameRoute(route, $.model.route)
        ? $.evolve({
            navigation: Navigation.Settled(),
            navigationRevision: revision,
          })
            .run(pushRoute(route))
            .run(ResetContentScroll.make().pipe(Command.asNoop))
        : $.evolve({
            navigation: Navigation.Leaving({ route, revision }),
            navigationRevision: revision,
          }).run(WaitBeforeNavigation.make({ route, revision }))
    },
    CompletedWaitBeforeNavigation: ($, { route, revision }) =>
      Navigation.match($.model.navigation, {
        Settled: () => $.model,
        Leaving: leaving =>
          leaving.revision === revision ? $.run(pushRoute(route)) : $.model,
      }),
    EnteredLabLink: $ => $.evolve({ labLink: 'Engaged' }),
    LeftLabLink: $ => $.evolve({ labLink: 'Resting' }),
    ToggledTheme: $ => {
      const theme = toggleTheme($.model.theme)
      return $.evolve({ theme }).run(
        ApplyTheme.make({ theme }).pipe(Command.asNoop),
      )
    },
    CompletedBootTheme: ($, { theme }) => $.evolve({ theme }),
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, route =>
      AppMessage.ChangedRoute({ route }),
    ),
  ],
  head: ({ model }) => headEntries(model.route),
  view: (h, model) =>
    AppRoute.match(model.route, {
      Home: () =>
        StandardBody(
          h,
          model,
          HomePage(h, {
            onEmit: {
              RequestedNavigation: ({ route }) => requestedNavigation(route),
            },
          }),
        ),
      Section: ({ params }) =>
        StandardBody(h, model, SectionView(h, params.section)),
      Post: route =>
        Option.match(findPost(route.params.section, route.params.slug), {
          onNone: () => NotFoundBody(h, notFoundPathOf(model.route)),
          onSome: summary =>
            StandardBody(
              h,
              model,
              PostPage(h, {
                key: AppRoute.printPath(route),
                props: { summary, initialReveal: model.navigated },
                onEmit: {
                  RequestedNavigation: ({ route }) =>
                    requestedNavigation(route),
                },
              }),
            ),
        }),
      NotFound: () => NotFoundBody(h, notFoundPathOf(model.route)),
    }),
})
