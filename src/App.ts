import { Effect, Option, Schema } from 'effect'

import { Command, Router } from '@effect/ui'
import { Html } from '@effect/ui/html'

import * as AppCommand from '../ps/output/Site.AppCommand/index.js'
import { sectionView } from '../ps/output/Site.View.Section/index.js'
import {
  notFoundBody,
  standardBody,
} from '../ps/output/Site.View.Shell/index.js'
import { findPost, postsInSection } from './content.ts'
import { headEntries } from './head.ts'
import { AppMessage } from './message.ts'
import { AppModel } from './model.ts'
import { Navigation } from './navigation.ts'
import { HomePage } from './pages/HomePage.ts'
import { PostPage } from './pages/PostPage.ts'
import { AppRoute, notFoundPathOf } from './route.ts'
import { Theme, toggleTheme } from './theme.ts'

const waitBeforeNavigation: (
  route: AppRoute,
  revision: number,
) => Effect.Effect<AppMessage> = AppCommand.waitBeforeNavigation

const resetContentScroll: Effect.Effect<void> = AppCommand.resetContentScroll

const bootTheme: Effect.Effect<AppMessage> = AppCommand.bootTheme

const applyTheme: (theme: Theme) => Effect.Effect<void> = AppCommand.applyTheme

export const WaitBeforeNavigation = Command.make(
  'WaitBeforeNavigation',
  { args: { route: AppRoute, revision: Schema.Int } },
  ({ route, revision }) => waitBeforeNavigation(route, revision),
)

export const ResetContentScroll = Command.make(
  'ResetContentScroll',
  {},
  () => resetContentScroll,
)

export const BootTheme = Command.make('BootTheme', {}, () => bootTheme)

export const ApplyTheme = Command.make(
  'ApplyTheme',
  { args: { theme: Theme } },
  ({ theme }) => applyTheme(theme),
)

const pushRoute = (route: AppRoute) =>
  Router.push(AppRoute, route).pipe(Command.asNoop)

const isSameRoute = Schema.toEquivalence(AppRoute)

const requestedNavigation = (route: AppRoute) =>
  AppMessage.RequestedNavigation({ route })

const shellMessages = {
  navigate: requestedNavigation,
  enteredLabLink: AppMessage.EnteredLabLink(),
  leftLabLink: AppMessage.LeftLabLink(),
  toggledTheme: AppMessage.ToggledTheme(),
}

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
  view: (h, model) => {
    const body = standardBody(h)(shellMessages)(model)
    const notFound = () =>
      notFoundBody(h)(requestedNavigation)(notFoundPathOf(model.route))
    return AppRoute.match(model.route, {
      Home: () =>
        body(
          HomePage(h, {
            onEmit: {
              RequestedNavigation: ({ route }) => requestedNavigation(route),
            },
          }),
        ),
      Section: ({ params }) =>
        body(
          sectionView(h)(requestedNavigation)(params.section)(
            postsInSection(params.section),
          ),
        ),
      Post: route =>
        Option.match(findPost(route.params.section, route.params.slug), {
          onNone: notFound,
          onSome: summary =>
            body(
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
      NotFound: notFound,
    })
  },
})
