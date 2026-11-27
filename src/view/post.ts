import { Array, Effect, Option } from 'effect'
import { Mount } from 'foldkit'
import { type Html, type HtmlBuilder } from 'foldkit/html'

import { findLoadedPost, neighboringPosts } from '../content'
import { attachDitheredImages } from '../dither/article'
import { type Model } from '../main'
import { Message } from '../message'
import { type Post, type PostSummary, visibleSlices } from '../post'
import { AppRoute } from '../route'
import { internalLink } from './link'
import { actionBarView, readingRailView } from './reading'

export const DitherImages = Mount.define('DitherImages', {
  messages: [Message.CompletedDitherImages],
  execute: ({ element }) =>
    attachDitheredImages(element).pipe(
      Effect.as(Message.CompletedDitherImages()),
    ),
})

const mediaPath = (source: string): string =>
  source.split(/[?#]/, 1)[0]?.toLowerCase() ?? ''

const coverView = (
  post: PostSummary,
  banner: string,
  h: HtmlBuilder<Message>,
): Html => {
  const path = mediaPath(banner)
  if (path.endsWith('.mp4')) {
    return h.div(
      [
        h.Class(
          'reveal-step reveal-step-2 post-cover overflow-hidden rounded-lg',
        ),
      ],
      [
        h.video([
          h.Src(banner),
          h.Attribute('autoplay', 'true'),
          h.Attribute('muted', 'true'),
          h.Attribute('loop', 'true'),
          h.Attribute('playsinline', 'true'),
          h.Preload('metadata'),
          h.AriaLabel(post.title),
          h.Class('post-cover-media'),
        ]),
      ],
    )
  }
  if (path.endsWith('.gif')) {
    return h.div(
      [
        h.Class(
          'reveal-step reveal-step-2 post-cover overflow-hidden rounded-lg',
        ),
      ],
      [
        h.img([
          h.Src(banner),
          h.Alt(post.title),
          h.Loading('eager'),
          h.Fetchpriority('high'),
          h.Class('post-cover-media'),
        ]),
      ],
    )
  }
  return h.div(
    [
      h.DataAttribute('dithered-image', ''),
      h.Class(
        'reveal-step reveal-step-2 dithered-image relative overflow-hidden post-cover rounded-lg',
      ),
    ],
    [
      h.img([
        h.Src(banner),
        h.Alt(post.title),
        h.DataAttribute('dithered-source', ''),
        h.Loading('eager'),
        h.Fetchpriority('high'),
        h.Class(
          'dithered-image-source absolute inset-0 h-full w-full object-cover',
        ),
      ]),
      h.canvas([
        h.AriaHidden(true),
        h.DataAttribute('dithered-canvas', ''),
        h.Class('cover-canvas block'),
      ]),
    ],
  )
}

const titleRowView = (post: PostSummary, h: HtmlBuilder<Message>): Html =>
  h.div(
    [
      h.Class(
        'reveal-step reveal-step-3 flex w-full min-w-0 items-center gap-3 text-[12px] leading-[1.7]',
      ),
    ],
    [
      h.h1(
        [
          h.Class(
            'min-w-0 font-instrument text-2xl leading-tight text-balance text-ink dark:text-neutral-100',
          ),
        ],
        [post.title],
      ),
      h.span([
        h.Class(
          'min-h-px min-w-6 flex-1 border-b border-neutral-300 dark:border-neutral-600',
        ),
      ]),
      h.span(
        [h.Class('shrink-0 text-right text-neutral-600 dark:text-neutral-400')],
        [post.dateLabel],
      ),
    ],
  )

const neighborLinkView = (
  neighbor: PostSummary,
  isNewer: boolean,
  h: HtmlBuilder<Message>,
): Html =>
  internalLink(
    AppRoute.Post({ section: neighbor.section, slug: neighbor.slug }),
    [
      h.Class(
        `group flex flex-col gap-1 rounded-md border border-hairline px-4 py-3 no-underline transition-colors hover:border-coral dark:border-neutral-800 ${isNewer ? 'items-end text-right' : 'items-start text-left'}`,
      ),
    ],
    [
      h.span(
        [
          h.Class(
            'text-[10px] uppercase tracking-[0.07em] text-neutral-600 dark:text-neutral-400',
          ),
        ],
        [isNewer ? 'Newer' : 'Older'],
      ),
      h.span(
        [
          h.Class(
            'font-instrument text-[15px] leading-snug text-ink group-hover:text-coral dark:text-neutral-200 dark:group-hover:text-coral-bright',
          ),
        ],
        [neighbor.title],
      ),
    ],
    h,
  )

const postNavigationView = (
  summary: PostSummary,
  h: HtmlBuilder<Message>,
): Html => {
  const { older, newer } = neighboringPosts(summary)
  if (Option.isNone(older) && Option.isNone(newer)) {
    return h.empty
  }
  return h.nav(
    [
      h.AriaLabel('Post navigation'),
      h.Class(
        'reveal-step reveal-step-4 mt-12 grid grid-cols-2 gap-3 border-t border-hairline pt-6 dark:border-neutral-800',
      ),
    ],
    [
      Option.match(older, {
        onNone: () => h.span([]),
        onSome: neighbor => neighborLinkView(neighbor, false, h),
      }),
      Option.match(newer, {
        onNone: () => h.span([]),
        onSome: neighbor => neighborLinkView(neighbor, true, h),
      }),
    ],
  )
}

const articleView = (model: Model, post: Post, h: HtmlBuilder<Message>): Html =>
  h.div(
    [
      h.DataAttribute('post-layout', 'true'),
      h.Class('post-layout relative w-full'),
    ],
    [
      Array.isReadonlyArrayEmpty(post.toc)
        ? h.empty
        : readingRailView(model.reading, h),
      h.article(
        [h.Class('min-w-0 space-y-6'), h.OnMount(DitherImages())],
        [
          Option.match(post.banner, {
            onNone: () => h.empty,
            onSome: banner => coverView(post, banner, h),
          }),
          titleRowView(post, h),
          h.div(
            [
              h.Class(
                'reveal-prose post-prose prose prose-neutral dark:prose-invert max-w-none prose-headings:font-instrument',
              ),
              h.DataAttribute('post-body', post.slug),
            ],
            Array.map(
              visibleSlices(model.postReveal, post.slices),
              (slice, index) =>
                h.div([
                  h.Class('post-slice'),
                  h.DataAttribute('post-slice', String(index)),
                  h.InnerHTML(slice),
                ]),
            ),
          ),
          actionBarView(post, model.copy, h),
          postNavigationView(post, h),
        ],
      ),
    ],
  )

const bodyPlaceholderWidths: ReadonlyArray<string> = [
  'w-full',
  'w-11/12',
  'w-4/5',
  'w-full',
  'w-10/12',
  'w-2/3',
]

const pendingArticleView = (
  summary: PostSummary,
  h: HtmlBuilder<Message>,
): Html =>
  h.div(
    [
      h.DataAttribute('post-layout', 'true'),
      h.Class('post-layout relative w-full'),
      h.Attribute('aria-busy', 'true'),
    ],
    [
      h.article(
        [h.Class('min-w-0 space-y-6')],
        [
          Option.match(summary.banner, {
            onNone: () => h.empty,
            onSome: banner => coverView(summary, banner, h),
          }),
          titleRowView(summary, h),
          h.div(
            [h.Class('space-y-3 pt-2')],
            [
              h.span([h.Class('sr-only')], ['Loading post…']),
              ...bodyPlaceholderWidths.map(width =>
                h.div(
                  [
                    h.Class(
                      `h-3 rounded bg-neutral-200 motion-safe:animate-pulse dark:bg-neutral-800 ${width}`,
                    ),
                    h.Attribute('aria-hidden', 'true'),
                  ]),
              ),
            ],
          ),
        ],
      ),
    ],
  )

export const postView = (
  model: Model,
  summary: PostSummary,
  h: HtmlBuilder<Message>,
): Html => {
  const loadFailed = Option.exists(
    model.failedPostSlug,
    slug => slug === summary.slug,
  )
  return Option.match(findLoadedPost(summary.slug), {
    onNone: () =>
      loadFailed
        ? h.p([h.Class('text-neutral-600')], ['This post could not be loaded.'])
        : pendingArticleView(summary, h),
    onSome: post => articleView(model, post, h),
  })
}
