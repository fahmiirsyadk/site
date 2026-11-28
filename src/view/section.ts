import { Array } from 'effect'

import { type Html } from '@effect/ui/html'

import { postsInSection } from '../content.ts'
import { AppMessage } from '../message.ts'
import { type PostSummary, type Section } from '../post.ts'
import { postRoute } from '../route.ts'
import { InternalLink } from './link.ts'

type H = Html.H<AppMessage>

const PostPreview = (h: H, post: PostSummary) =>
  h.div
    .key(post.slug)
    .class('flex w-full items-center gap-3 py-2 text-[12px] leading-[1.7]')
    .children(
      InternalLink(h, postRoute(post.section, post.slug), route =>
        AppMessage.RequestedNavigation({ route }),
      )
        .class(
          'shrink-0 font-instrument text-[16px] leading-[1.3] text-ink no-underline hover:text-coral dark:text-neutral-200 dark:hover:text-coral-bright',
        )
        .children(post.title),
      h.span.class(
        'min-h-px min-w-6 flex-1 border-b border-neutral-300 dark:border-neutral-600',
      ),
      h.span
        .class(
          'shrink-0 whitespace-nowrap text-right text-neutral-600 dark:text-neutral-400',
        )
        .children(post.dateLabel),
    )

export const SectionView = (h: H, section: Section) => {
  const posts = postsInSection(section)
  return h.div
    .class('space-y-6')
    .children(
      h.h1
        .class(
          'reveal-step reveal-step-2 text-[12px] font-semibold leading-[1.7] text-ink dark:text-neutral-100',
        )
        .children(section),
      Array.isReadonlyArrayNonEmpty(posts)
        ? h.div
            .class('reveal-step reveal-step-3 flex w-full flex-col')
            .children(posts.map(post => PostPreview(h, post)))
        : h.p
            .class(
              'reveal-step reveal-step-3 text-[12px] text-neutral-600 dark:text-neutral-400',
            )
            .children('Nothing here yet.'),
    )
}
