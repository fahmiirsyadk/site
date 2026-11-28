import { Option } from 'effect'

import { Mount, type View } from '@effect/ui'
import { type Html } from '@effect/ui/html'

import {
  attachHollowMark,
  hollowStateAttribute,
} from '../../ps/output/Site.HollowMark/index.js'
import {
  attachSeaFooter,
  seaStateAttribute,
} from '../../ps/output/Site.SeaFooter/index.js'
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
} from '../config.ts'
import { AppMessage } from '../message.ts'
import { type AppModel } from '../model.ts'
import { Navigation } from '../navigation.ts'
import { attachedStream } from '../paint.ts'
import { type Section } from '../post.ts'
import { AppRoute, homeRoute, sectionRoute } from '../route.ts'
import { type Theme, toggleLabel } from '../theme.ts'
import { MoonIcon, SunIcon } from './icons.ts'
import { InternalLink } from './link.ts'

type H = Html.H<AppMessage>

export const DrawSeaFooter = Mount.makeStream(
  'DrawSeaFooter',
  {},
  (node: HTMLElement) => attachedStream(node, attachSeaFooter),
)

export const DrawHollowMark = Mount.makeStream(
  'DrawHollowMark',
  {},
  (node: HTMLElement) => attachedStream(node, attachHollowMark),
)

const followLink = (route: AppRoute) =>
  AppMessage.RequestedNavigation({ route })

const activeSectionOf = (route: AppRoute): Option.Option<Section> =>
  AppRoute.match(route, {
    Home: () => Option.none(),
    Section: ({ params }) => Option.some(params.section),
    Post: ({ params }) => Option.some(params.section),
    NotFound: () => Option.none(),
  })

const linkClass = (current: boolean): string =>
  current
    ? 'text-coral transition-colors dark:text-coral-bright'
    : 'text-neutral-500 transition-colors hover:text-coral dark:text-neutral-400 dark:hover:text-coral-bright'

const NavigationLink = (
  h: H,
  section: Section,
  label: string,
  active: Option.Option<Section>,
) => {
  const current = Option.exists(active, value => value === section)
  return InternalLink(h, sectionRoute(section), followLink)
    .attr('aria-current', current ? 'page' : 'false')
    .class(linkClass(current))
    .children(label)
}

const LabLink = (h: H, active: Option.Option<Section>) => {
  const current = Option.exists(active, value => value === 'lab')
  return InternalLink(h, sectionRoute('lab'), followLink)
    .attrs({
      'aria-current': current ? 'page' : 'false',
      'data-lab-link': 'true',
    })
    .on('mouseenter', AppMessage.EnteredLabLink())
    .on('mouseleave', AppMessage.LeftLabLink())
    .on('focus', AppMessage.EnteredLabLink())
    .on('blur', AppMessage.LeftLabLink())
    .class(linkClass(current))
    .children('lab')
}

const ThemeToggle = (h: H, theme: Theme) => {
  const label = toggleLabel(theme)
  return h.button
    .attrs({ type: 'button', title: label, 'aria-label': label })
    .on('click', AppMessage.ToggledTheme())
    .class('footer-theme-toggle')
    .children(
      h.span.class('theme-sun').children(SunIcon(h)),
      h.span.class('theme-moon').children(MoonIcon(h)),
    )
}

const labInteractionOf = (model: AppModel): string =>
  model.labLink === 'Engaged' ||
  Option.exists(activeSectionOf(model.route), section => section === 'lab')
    ? labInteractionHovered
    : labInteractionIdle

const HollowMark = (h: H, model: AppModel) =>
  h.canvas
    .attrs({
      [`data-${labInteractionKey}`]: labInteractionOf(model),
      [hollowStateAttribute]: 'starting',
      role: 'img',
      'aria-label': 'Faah hollow mark',
    })
    .class(hollowMarkClass)
    .onMount(DrawHollowMark())

const routeMotionOf = (model: AppModel): string =>
  Navigation.match(model.navigation, {
    Settled: () => routeMotionIdle,
    Leaving: () => routeMotionLeaving,
  })

const SiteHeader = (h: H, model: AppModel) => {
  const active = activeSectionOf(model.route)
  return h.header
    .class(
      'reveal-step reveal-step-1 [&_a:focus-visible]:text-coral-deep [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-4 [&_a:focus-visible]:outline-coral-deep dark:[&_a:focus-visible]:text-coral-bright dark:[&_a:focus-visible]:outline-coral-bright',
    )
    .children(
      h.div.class('w-16').children(HollowMark(h, model)),
      h.div
        .class('mt-10 flex flex-wrap items-baseline gap-x-5 gap-y-2')
        .children(
          InternalLink(h, homeRoute, followLink)
            .class(
              'font-instrument text-[18px] font-semibold tracking-tight text-ink no-underline transition-colors hover:text-coral dark:text-neutral-100 dark:hover:text-coral-bright',
            )
            .children(brandMark),
          h.nav
            .attr('aria-label', 'Primary navigation')
            .class('flex items-center gap-4 text-xs leading-none')
            .children(
              NavigationLink(h, 'thought', 'thought', active),
              LabLink(h, active),
              ThemeToggle(h, model.theme),
            ),
        ),
    )
}

const SiteFooter = (h: H, model: AppModel) =>
  h.div
    .class('flex w-full min-h-0 flex-1 flex-col self-stretch mt-14')
    .children(
      h.div
        .attrs({
          id: seaFooterId,
          [`data-${labInteractionKey}`]: labInteractionOf(model),
        })
        .class(
          'reveal-step reveal-step-4 relative mt-10 flex min-h-0 w-[calc(100%+4rem)] -mx-8 max-w-none flex-1 overflow-hidden rounded-lg bg-transparent dark:bg-ink',
        )
        .children(
          h.canvas
            .attrs({ id: seaCanvasId, [seaStateAttribute]: 'starting' })
            .class('block w-full touch-none bg-transparent')
            .onMount(DrawSeaFooter()),
        ),
    )

export const StandardBody = <C extends View.Content<AppMessage, unknown>>(
  h: H,
  model: AppModel,
  page: C,
) =>
  h.div
    .class(
      'h-dvh max-h-dvh overflow-hidden bg-paper text-ink antialiased dark:bg-neutral-950 dark:text-neutral-100',
    )
    .children(
      h.div
        .class('flex h-full w-full flex-col overflow-hidden md:flex-row')
        .children(
          h.main
            .class(
              'flex h-full min-h-0 min-w-0 flex-1 flex-col border-t border-hairline bg-white dark:border-neutral-800 dark:bg-neutral-900 md:border-t-0',
            )
            .children(
              h.div
                .id(contentScrollId)
                .class(
                  'flex h-full min-h-0 w-full flex-1 flex-col items-center justify-start overflow-y-auto bg-white px-8 pb-0 pt-4 dark:bg-neutral-900 md:pt-14',
                )
                .children(
                  h.div
                    .class('w-full max-w-lg shrink-0 text-left')
                    .children(
                      SiteHeader(h, model),
                      h.div
                        .id(pageViewId)
                        .attr(`data-${routeMotionKey}`, routeMotionOf(model))
                        .class('route-content mt-7')
                        .children(page),
                    ),
                  SiteFooter(h, model),
                ),
            ),
        ),
    )

export const NotFoundBody = (h: H, path: string) =>
  h.div
    .class(
      'flex min-h-screen w-full flex-col items-center justify-center bg-paper px-8 text-ink antialiased dark:bg-neutral-950 dark:text-neutral-100',
    )
    .children(
      h.h1
        .class(
          'reveal-step reveal-step-2 text-2xl font-semibold tracking-tight',
        )
        .children('Not found'),
      h.p
        .class(
          'reveal-step reveal-step-2 mt-2 text-sm text-neutral-500 dark:text-neutral-400',
        )
        .children(path),
      InternalLink(h, homeRoute, followLink)
        .class(
          'reveal-step reveal-step-2 mt-6 text-xs uppercase tracking-[0.2em] text-neutral-500 transition-colors hover:text-coral dark:text-neutral-400 dark:hover:text-coral-bright',
        )
        .children('Back to the start'),
    )
