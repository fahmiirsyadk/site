import { Array } from 'effect'
import { type Html, type HtmlBuilder } from 'foldkit/html'

import { postsInSection } from '../content'
import { type Message } from '../message'
import { type PostSummary, type Section } from '../post'
import { AppRoute } from '../route'
import { internalLink } from './link'

const postPreview = (post: PostSummary, h: HtmlBuilder<Message>): Html =>
  h.keyed('div')(
    post.slug,
    [h.Class('flex w-full items-center gap-3 py-2 text-[12px] leading-[1.7]')],
    [
      internalLink(
        AppRoute.Post({ section: post.section, slug: post.slug }),
        [
          h.Class(
            'shrink-0 font-instrument text-[16px] leading-[1.3] text-ink no-underline hover:text-coral dark:text-neutral-200 dark:hover:text-coral-bright',
          ),
        ],
        [post.title],
        h,
      ),
      h.span([
        h.Class(
          'min-h-px min-w-6 flex-1 border-b border-neutral-300 dark:border-neutral-600',
        ),
      ]),
      h.span(
        [
          h.Class(
            'shrink-0 whitespace-nowrap text-right text-neutral-600 dark:text-neutral-400',
          ),
        ],
        [post.dateLabel],
      ),
    ],
  )

export const sectionView = (section: Section, h: HtmlBuilder<Message>): Html =>
  h.div(
    [h.Class('space-y-6')],
    [
      h.h1(
        [
          h.Class(
            'reveal-step reveal-step-2 text-[12px] font-semibold leading-[1.7] text-ink dark:text-neutral-100',
          ),
        ],
        [section],
      ),
      Array.match(postsInSection(section), {
        onEmpty: () =>
          h.p(
            [
              h.Class(
                'reveal-step reveal-step-3 text-[12px] text-neutral-600 dark:text-neutral-400',
              ),
            ],
            ['Nothing here yet.'],
          ),
        onNonEmpty: posts =>
          h.div(
            [h.Class('reveal-step reveal-step-3 flex w-full flex-col')],
            posts.map(post => postPreview(post, h)),
          ),
      }),
    ],
  )
