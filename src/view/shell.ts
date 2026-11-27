import { Effect, Option } from 'effect'
import { Mount } from 'foldkit'
import { type Html, type HtmlBuilder } from 'foldkit/html'

import {
  brandMark,
  contentScrollId,
  hollowMarkClass,
  labInteractionHovered,
  labInteractionIdle,
  labInteractionKey,
  pageViewId,
  routeMotionIdle,
  routeMotionKey,
  routeMotionLeaving,
  seaCanvasId,
  seaFooterId,
} from '../config'
import { attachHollowMark, hollowStateAttribute } from '../hollow/mark'
import { type Model } from '../main'
import { Message } from '../message'
import { Navigation } from '../navigation'
import { type Section } from '../post'
import { AppRoute } from '../route'
import { attachSeaFooter, seaStateAttribute } from '../sea/footer'
import { type Theme, toggleLabel } from '../theme'
import { moonIcon, sunIcon } from './icons'
import { internalLink } from './link'

export const SeaFooter = Mount.define('SeaFooter', {
  messages: [Message.CompletedSeaFooter],
  execute: ({ element }) =>
    attachSeaFooter(element).pipe(Effect.as(Message.CompletedSeaFooter())),
})

export const HollowMark = Mount.define('HollowMark', {
  messages: [Message.CompletedHollowMark],
  execute: ({ element }) =>
    attachHollowMark(element).pipe(Effect.as(Message.CompletedHollowMark())),
})

const activeSectionOf = (route: AppRoute): Option.Option<Section> =>
  AppRoute.match<Option.Option<Section>>(route, {
    Home: () => Option.none(),
    Section: ({ section }) => Option.some(section),
    Post: ({ section }) => Option.some(section),
    NotFound: () => Option.none(),
  })

const linkClass = (current: boolean): string =>
  current
    ? 'text-coral transition-colors dark:text-coral-bright'
    : 'text-neutral-500 transition-colors hover:text-coral dark:text-neutral-400 dark:hover:text-coral-bright'

const navigationLink = (
  section: Section,
  label: string,
  active: Option.Option<Section>,
  h: HtmlBuilder<Message>,
): Html => {
  const current = Option.exists(active, value => value === section)
  return internalLink(
    AppRoute.Section({ section }),
    [
      h.Attribute('aria-current', current ? 'page' : 'false'),
      h.Class(linkClass(current)),
    ],
    [label],
    h,
  )
}

const labLink = (
  active: Option.Option<Section>,
  h: HtmlBuilder<Message>,
): Html => {
  const current = Option.exists(active, value => value === 'lab')
  return internalLink(
    AppRoute.Section({ section: 'lab' }),
    [
      h.Attribute('aria-current', current ? 'page' : 'false'),
      h.DataAttribute('lab-link', 'true'),
      h.OnMouseEnter(Message.EnteredLabLink()),
      h.OnMouseLeave(Message.LeftLabLink()),
      h.OnFocus(Message.EnteredLabLink()),
      h.OnBlur(Message.LeftLabLink()),
      h.Class(linkClass(current)),
    ],
    ['lab'],
    h,
  )
}

const themeToggle = (theme: Theme, h: HtmlBuilder<Message>): Html => {
  const label = toggleLabel(theme)
  return h.button(
    [
      h.Type('button'),
      h.OnClick(Message.ToggledTheme()),
      h.Title(label),
      h.Attribute('aria-label', label),
      h.Class('footer-theme-toggle'),
    ],
    [
      h.span([h.Class('theme-sun')], [sunIcon]),
      h.span([h.Class('theme-moon')], [moonIcon]),
    ],
  )
}

const labInteractionOf = (model: Model): string =>
  model.labLink === 'Engaged' ||
  Option.exists(activeSectionOf(model.route), section => section === 'lab')
    ? labInteractionHovered
    : labInteractionIdle

const hollowMark = (model: Model, h: HtmlBuilder<Message>): Html =>
  h.canvas([
    h.Class(hollowMarkClass),
    h.DataAttribute(labInteractionKey, labInteractionOf(model)),
    h.Attribute(hollowStateAttribute, 'starting'),
    h.Role('img'),
    h.Attribute('aria-label', 'Faah hollow mark'),
    h.OnMount(HollowMark()),
  ])

const routeMotionOf = (model: Model): string =>
  Navigation.match(model.navigation, {
    Settled: () => routeMotionIdle,
    Leaving: () => routeMotionLeaving,
  })

const siteHeader = (model: Model, h: HtmlBuilder<Message>): Html => {
  const active = activeSectionOf(model.route)
  return h.header(
    [
      h.Class(
        'reveal-step reveal-step-1 [&_a:focus-visible]:text-coral-deep [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-4 [&_a:focus-visible]:outline-coral-deep dark:[&_a:focus-visible]:text-coral-bright dark:[&_a:focus-visible]:outline-coral-bright',
      ),
    ],
    [
      h.div([h.Class('w-16')], [hollowMark(model, h)]),
      h.div(
        [h.Class('mt-10 flex flex-wrap items-baseline gap-x-5 gap-y-2')],
        [
          internalLink(
            AppRoute.Home(),
            [
              h.Class(
                'font-instrument text-[18px] font-semibold tracking-tight text-ink no-underline transition-colors hover:text-coral dark:text-neutral-100 dark:hover:text-coral-bright',
              ),
            ],
            [brandMark],
            h,
          ),
          h.nav(
            [
              h.Attribute('aria-label', 'Primary navigation'),
              h.Class('flex items-center gap-4 text-xs leading-none'),
            ],
            [
              navigationLink('thought', 'thought', active, h),
              labLink(active, h),
              themeToggle(model.theme, h),
            ],
          ),
        ],
      ),
    ],
  )
}

const siteFooter = (model: Model, h: HtmlBuilder<Message>): Html =>
  h.div(
    [h.Class('flex w-full min-h-0 flex-1 flex-col self-stretch mt-14')],
    [
      h.div(
        [
          h.Id(seaFooterId),
          h.DataAttribute(labInteractionKey, labInteractionOf(model)),
          h.Class(
            'reveal-step reveal-step-4 relative mt-10 flex min-h-0 w-[calc(100%+4rem)] -mx-8 max-w-none flex-1 overflow-hidden rounded-lg bg-transparent dark:bg-ink',
          ),
        ],
        [
          h.canvas([
            h.Id(seaCanvasId),
            h.Attribute(seaStateAttribute, 'starting'),
            h.Class('block w-full touch-none bg-transparent'),
            h.OnMount(SeaFooter()),
          ]),
        ],
      ),
    ],
  )

export const standardBody = (
  model: Model,
  page: Html,
  h: HtmlBuilder<Message>,
): Html =>
  h.div(
    [
      h.Class(
        'h-dvh max-h-dvh overflow-hidden bg-paper text-ink antialiased dark:bg-neutral-950 dark:text-neutral-100',
      ),
    ],
    [
      h.div(
        [h.Class('flex h-full w-full flex-col overflow-hidden md:flex-row')],
        [
          h.main(
            [
              h.Class(
                'flex h-full min-h-0 min-w-0 flex-1 flex-col border-t border-hairline bg-white dark:border-neutral-800 dark:bg-neutral-900 md:border-t-0',
              ),
            ],
            [
              h.div(
                [
                  h.Id(contentScrollId),
                  h.Class(
                    'flex h-full min-h-0 w-full flex-1 flex-col items-center justify-start overflow-y-auto bg-white px-8 pb-0 pt-4 dark:bg-neutral-900 md:pt-14',
                  ),
                ],
                [
                  h.div(
                    [h.Class('w-full max-w-lg shrink-0 text-left')],
                    [
                      siteHeader(model, h),
                      h.div(
                        [
                          h.Id(pageViewId),
                          h.DataAttribute(routeMotionKey, routeMotionOf(model)),
                          h.Class('route-content mt-7'),
                        ],
                        [page],
                      ),
                    ],
                  ),
                  siteFooter(model, h),
                ],
              ),
            ],
          ),
        ],
      ),
    ],
  )

export const notFoundBody = (path: string, h: HtmlBuilder<Message>): Html =>
  h.div(
    [
      h.Class(
        'flex min-h-screen w-full flex-col items-center justify-center bg-paper px-8 text-ink antialiased dark:bg-neutral-950 dark:text-neutral-100',
      ),
    ],
    [
      h.h1(
        [
          h.Class(
            'reveal-step reveal-step-2 text-2xl font-semibold tracking-tight',
          ),
        ],
        ['Not found'],
      ),
      h.p(
        [
          h.Class(
            'reveal-step reveal-step-2 mt-2 text-sm text-neutral-500 dark:text-neutral-400',
          ),
        ],
        [path],
      ),
      internalLink(
        AppRoute.Home(),
        [
          h.Class(
            'reveal-step reveal-step-2 mt-6 text-xs uppercase tracking-[0.2em] text-neutral-500 transition-colors hover:text-coral dark:text-neutral-400 dark:hover:text-coral-bright',
          ),
        ],
        ['Back to the start'],
        h,
      ),
    ],
  )
