import { Array, Option } from 'effect'

import { type Html } from '@effect/ui/html'

import { PostPageMessage } from '../pages/PostPageSchema.ts'
import { type CopyState, CopyStatus, type Post } from '../post.ts'
import {
  type HeadingPosition,
  type ReadingProgress,
  progressCommandOf,
} from '../reading.ts'
import { sectionRoute } from '../route.ts'
import { ChainLinkIcon, CheckIcon, HomeArrowIcon } from './icons.ts'
import { InternalLink } from './link.ts'

type H = Html.H<PostPageMessage>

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

const tickClass =
  'group absolute right-0 z-30 h-[1%] w-16 cursor-pointer lg:w-20'

const Tick = (h: H, headings: ReadonlyArray<HeadingPosition>, value: number) =>
  h.span
    .attr('aria-hidden', 'true')
    .attr('data-reading-progress-tick', `${value}`)
    .class(tickClass)
    .style({ top: `${value}%` })
    .on('click', PostPageMessage.ClickedReadingTick({ percent: value }))
    .children(h.span.class(`${markerClass(headings, value)} top-0`))

const BottomTick = (h: H, headings: ReadonlyArray<HeadingPosition>) =>
  h.span
    .attr('aria-hidden', 'true')
    .attr('data-reading-progress-tick', `${tickCount}`)
    .class(tickClass)
    .style({ bottom: '0px' })
    .on('click', PostPageMessage.ClickedReadingTick({ percent: tickCount }))
    .children(h.span.class(`${markerClass(headings, tickCount)} bottom-0`))

const Slider = (h: H, percent: number) =>
  h.div
    .attrs({
      'aria-label': 'Reading progress',
      'aria-orientation': 'vertical',
      'aria-valuemax': `${tickCount}`,
      'aria-valuemin': '0',
      'aria-valuenow': `${percent}`,
      'aria-valuetext': `${percent}% read`,
      role: 'slider',
      tabindex: '0',
    })
    .class(
      'peer absolute inset-y-0 -right-2 z-20 w-16 cursor-pointer touch-manipulation outline-none',
    )
    .on(
      'keydown',
      ({ key }) =>
        Option.match(progressCommandOf(key), {
          onNone: () => undefined,
          onSome: command =>
            PostPageMessage.PressedReadingProgressKey({ command }),
        }),
      { preventDefault: true },
    )

const Handle = (h: H, percent: number) =>
  h.span
    .attr('aria-hidden', 'true')
    .class(
      'pointer-events-none absolute right-0 z-40 h-px w-3 peer-focus-visible:outline-1 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-orange-500 peer-focus-visible:outline-dashed lg:w-5',
    )
    .style({ top: `${percent}%` })
    .children(
      h.span
        .class('absolute top-1/2 right-6 hidden -translate-y-1/2 lg:block')
        .children(
          h.span
            .class(
              'font-mono text-xs leading-none text-orange-500 tabular-nums',
            )
            .children(`${percent}%`),
        ),
      h.span.class('absolute inset-0 origin-right bg-orange-500'),
    )

export const ReadingRail = (h: H, reading: ReadingProgress) =>
  h.aside
    .class(
      'reveal-step reveal-step-4 absolute inset-y-0 right-[calc((100%-100vw)/2+0.25rem)] z-20 w-2.5 lg:right-[calc((100%-100vw)/2+2rem)] lg:w-4',
    )
    .children(
      h.div.class('sticky top-32 h-[calc(100vh-16rem)] w-2.5 lg:w-4').children(
        Array.makeBy(tickCount, index => Tick(h, reading.headings, index)),
        BottomTick(h, reading.headings),
        Slider(h, reading.percent),
        Handle(h, reading.percent),
      ),
    )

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

export const ActionBar = (h: H, post: Post, copy: CopyState) =>
  h.div.class('reveal-step reveal-step-4 post-action-bar').children(
    InternalLink(h, sectionRoute(post.section), route =>
      PostPageMessage.ClickedInternalLink({ route }),
    )
      .attrs({ 'aria-label': 'Back to section', title: 'Back to section' })
      .class('post-action-button')
      .children(HomeArrowIcon(h)),
    h.button
      .attrs({
        type: 'button',
        'aria-label': copyLabel(copy.status),
        title: copyTitle(copy.status),
      })
      .on('click', PostPageMessage.ClickedCopyLink())
      .class('post-action-button')
      .children(
        CopyStatus.match(copy.status, {
          NotCopied: () => ChainLinkIcon(h),
          Copied: () => CheckIcon(h),
        }),
      ),
  )
