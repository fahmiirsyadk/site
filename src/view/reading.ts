import { Array, Option } from 'effect'
import { type Html, type HtmlBuilder } from 'foldkit/html'

import { Message } from '../message'
import { type CopyState, CopyStatus, type Post } from '../post'
import {
  type HeadingPosition,
  type ReadingProgress,
  progressCommandOf,
} from '../reading'
import { AppRoute } from '../route'
import { chainLinkIcon, checkIcon, homeArrowIcon } from './icons'
import { internalLink } from './link'

const tickCount = 100

const baseTickClass =
  'absolute right-0 h-px w-3 origin-right scale-x-[0.375] bg-neutral-300 transition-[scale,background-color] duration-150 ease-out motion-reduce:transition-none group-hover:scale-x-100 group-hover:bg-neutral-600 dark:bg-gray-800 dark:group-hover:bg-gray-500 lg:w-5'

const headingScale = (level: number): string => {
  if (level === 2) {
    return 'scale-x-100 bg-neutral-500 dark:bg-gray-600'
  }
  if (level === 3) {
    return 'scale-x-[0.875] bg-neutral-500/85 dark:bg-gray-600/85'
  }
  if (level === 4) {
    return 'scale-x-75 bg-neutral-500/70 dark:bg-gray-600/70'
  }
  return 'scale-x-[0.625] bg-neutral-500/55 dark:bg-gray-600/55'
}

const headingTickClass = (level: number): string =>
  `absolute right-0 h-px w-3 origin-right transition-[scale,background-color] duration-150 ease-out motion-reduce:transition-none group-hover:scale-x-100 group-hover:bg-neutral-600 dark:group-hover:bg-gray-500 lg:w-5 ${headingScale(level)}`

const markerClass = (
  headings: ReadonlyArray<HeadingPosition>,
  value: number,
): string =>
  Option.match(
    Array.findFirst(headings, heading => heading.progress === value),
    {
      onNone: () => baseTickClass,
      onSome: heading => headingTickClass(heading.level),
    },
  )

const tickView = (
  headings: ReadonlyArray<HeadingPosition>,
  value: number,
  h: HtmlBuilder<Message>,
): Html =>
  h.span(
    [
      h.AriaHidden(true),
      h.DataAttribute('reading-progress-tick', `${value}`),
      h.Class('group absolute right-0 z-30 h-[1%] w-16 cursor-pointer lg:w-20'),
      h.Style({ top: `${value}%` }),
      h.OnClick(Message.ClickedReadingTick({ percent: value })),
    ],
    [h.span([h.Class(`${markerClass(headings, value)} top-0`)])],
  )

const bottomTickView = (
  headings: ReadonlyArray<HeadingPosition>,
  h: HtmlBuilder<Message>,
): Html =>
  h.span(
    [
      h.AriaHidden(true),
      h.DataAttribute('reading-progress-tick', `${tickCount}`),
      h.Class('group absolute right-0 z-30 h-[1%] w-16 cursor-pointer lg:w-20'),
      h.Style({ bottom: '0px' }),
      h.OnClick(Message.ClickedReadingTick({ percent: tickCount })),
    ],
    [h.span([h.Class(`${markerClass(headings, tickCount)} bottom-0`)])],
  )

const sliderView = (percent: number, h: HtmlBuilder<Message>): Html =>
  h.div([
    h.AriaLabel('Reading progress'),
    h.AriaOrientation('vertical'),
    h.Attribute('aria-valuemax', `${tickCount}`),
    h.Attribute('aria-valuemin', '0'),
    h.Attribute('aria-valuenow', `${percent}`),
    h.Attribute('aria-valuetext', `${percent}% read`),
    h.Class(
      'peer absolute inset-y-0 -right-2 z-20 w-16 cursor-pointer touch-manipulation outline-none',
    ),
    h.Role('slider'),
    h.Attribute('tabindex', '0'),
    h.OnKeyDownPreventDefault(key =>
      Option.map(progressCommandOf(key), command =>
        Message.PressedReadingProgressKey({ command }),
      ),
    ),
  ])

const handleView = (percent: number, h: HtmlBuilder<Message>): Html =>
  h.span(
    [
      h.AriaHidden(true),
      h.Class(
        'pointer-events-none absolute right-0 z-40 h-px w-3 peer-focus-visible:outline-1 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-orange-500 peer-focus-visible:outline-dashed lg:w-5',
      ),
      h.Style({ top: `${percent}%` }),
    ],
    [
      h.span(
        [h.Class('absolute top-1/2 right-6 hidden -translate-y-1/2 lg:block')],
        [
          h.span(
            [
              h.Class(
                'font-mono text-xs leading-none text-orange-500 tabular-nums',
              ),
            ],
            [`${percent}%`],
          ),
        ],
      ),
      h.span([h.Class('absolute inset-0 origin-right bg-orange-500')]),
    ],
  )

export const readingRailView = (
  reading: ReadingProgress,
  h: HtmlBuilder<Message>,
): Html => {
  const ticks = Array.makeBy(tickCount, index =>
    tickView(reading.headings, index, h),
  )
  return h.aside(
    [
      h.Class(
        'reveal-step reveal-step-4 absolute inset-y-0 right-[calc((100%-100vw)/2+0.25rem)] z-20 w-2.5 lg:right-[calc((100%-100vw)/2+2rem)] lg:w-4',
      ),
    ],
    [
      h.div(
        [h.Class('sticky top-32 h-[calc(100vh-16rem)] w-2.5 lg:w-4')],
        [
          ...ticks,
          bottomTickView(reading.headings, h),
          sliderView(reading.percent, h),
          handleView(reading.percent, h),
        ],
      ),
    ],
  )
}

const copyLabel = (status: CopyStatus): string =>
  CopyStatus.match(status, {
    NotCopied: () => 'Copy link to clipboard',
    Copied: () => 'Link copied',
  })

const copyTitle = (status: CopyStatus): string =>
  CopyStatus.match(status, {
    NotCopied: () => 'Copy link',
    Copied: () => 'Copied',
  })

const copyIcon = (status: CopyStatus): Html =>
  CopyStatus.match<Html>(status, {
    NotCopied: () => chainLinkIcon,
    Copied: () => checkIcon,
  })

export const actionBarView = (
  post: Post,
  copy: CopyState,
  h: HtmlBuilder<Message>,
): Html =>
  h.div(
    [h.Class('reveal-step reveal-step-4 post-action-bar')],
    [
      internalLink(
        AppRoute.Section({ section: post.section }),
        [
          h.AriaLabel('Back to section'),
          h.Title('Back to section'),
          h.Class('post-action-button'),
        ],
        [homeArrowIcon],
        h,
      ),
      h.button(
        [
          h.Type('button'),
          h.OnClick(Message.ClickedCopyLink()),
          h.AriaLabel(copyLabel(copy.status)),
          h.Title(copyTitle(copy.status)),
          h.Class('post-action-button'),
        ],
        [copyIcon(copy.status)],
      ),
    ],
  )
