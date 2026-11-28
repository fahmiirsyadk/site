import { Array, Option } from 'effect'

import { Mount } from '@effect/ui'
import { type Html } from '@effect/ui/html'

import { neighboringPosts } from '../content.ts'
import { attachDitheredImages } from '../dither/article.ts'
import { PostPageMessage, type PostPageModel } from '../pages/PostPageSchema.ts'
import { attachedStream } from '../paint.ts'
import { type Post, type PostSummary, visibleSlices } from '../post.ts'
import { readingProgressStream } from '../readingBrowser.ts'
import { postRoute } from '../route.ts'
import { InternalLink } from './link.ts'
import { PostSlice } from './postBody.ts'
import { ActionBar, ReadingRail } from './reading.ts'

type H = Html.H<PostPageMessage>

// Mount yang tidak melapor apa pun: stream-nya tidak pernah memancarkan nilai
// dan hidup selama elemennya, jadi scope attach* ditutup saat elemen hilang.
export const DitherImages = Mount.makeStream(
  'DitherImages',
  {},
  (node: HTMLElement) => attachedStream(node, attachDitheredImages),
)

export const TrackReadingProgress = Mount.makeStream(
  'TrackReadingProgress',
  {},
  (node: HTMLElement) => readingProgressStream(node),
)

const mediaPath = (source: string): string =>
  source.split(/[?#]/, 1)[0]?.toLowerCase() ?? ''

const coverClass =
  'reveal-step reveal-step-2 post-cover overflow-hidden rounded-lg'

const Cover = (h: H, post: PostSummary, banner: string) => {
  const path = mediaPath(banner)
  if (path.endsWith('.mp4')) {
    return h.div.class(coverClass).children(
      h.video
        .attrs({
          src: banner,
          autoplay: 'true',
          muted: 'true',
          loop: 'true',
          playsinline: 'true',
          preload: 'metadata',
          'aria-label': post.title,
        })
        .class('post-cover-media'),
    )
  }
  if (path.endsWith('.gif')) {
    return h.div.class(coverClass).children(
      h.img
        .attrs({
          src: banner,
          alt: post.title,
          loading: 'eager',
          fetchpriority: 'high',
        })
        .class('post-cover-media'),
    )
  }
  return h.div
    .attr('data-dithered-image', '')
    .class(
      'reveal-step reveal-step-2 dithered-image relative overflow-hidden post-cover rounded-lg',
    )
    .children(
      h.img
        .attrs({
          src: banner,
          alt: post.title,
          'data-dithered-source': '',
          loading: 'eager',
          fetchpriority: 'high',
        })
        .class(
          'dithered-image-source absolute inset-0 h-full w-full object-cover',
        ),
      h.canvas
        .attrs({ 'aria-hidden': 'true', 'data-dithered-canvas': '' })
        .class('cover-canvas block'),
    )
}

const MaybeCover = (h: H, post: PostSummary) =>
  Option.match(post.banner, {
    onNone: () => null,
    onSome: banner => Cover(h, post, banner),
  })

const TitleRow = (h: H, post: PostSummary) =>
  h.div
    .class(
      'reveal-step reveal-step-3 flex w-full min-w-0 items-center gap-3 text-[12px] leading-[1.7]',
    )
    .children(
      h.h1
        .class(
          'min-w-0 font-instrument text-2xl leading-tight text-balance text-ink dark:text-neutral-100',
        )
        .children(post.title),
      h.span.class(
        'min-h-px min-w-6 flex-1 border-b border-neutral-300 dark:border-neutral-600',
      ),
      h.span
        .class('shrink-0 text-right text-neutral-600 dark:text-neutral-400')
        .children(post.dateLabel),
    )

const NeighborLink = (h: H, neighbor: PostSummary, isNewer: boolean) =>
  InternalLink(h, postRoute(neighbor.section, neighbor.slug), route =>
    PostPageMessage.ClickedInternalLink({ route }),
  )
    .class(
      `group flex flex-col gap-1 rounded-md border border-hairline px-4 py-3 no-underline transition-colors hover:border-coral dark:border-neutral-800 ${isNewer ? 'items-end text-right' : 'items-start text-left'}`,
    )
    .children(
      h.span
        .class(
          'text-[10px] uppercase tracking-[0.07em] text-neutral-600 dark:text-neutral-400',
        )
        .children(isNewer ? 'Newer' : 'Older'),
      h.span
        .class(
          'font-instrument text-[15px] leading-snug text-ink group-hover:text-coral dark:text-neutral-200 dark:group-hover:text-coral-bright',
        )
        .children(neighbor.title),
    )

const PostNavigation = (h: H, summary: PostSummary) => {
  const { older, newer } = neighboringPosts(summary)
  if (Option.isNone(older) && Option.isNone(newer)) {
    return null
  }
  return h.nav
    .attr('aria-label', 'Post navigation')
    .class(
      'reveal-step reveal-step-4 mt-12 grid grid-cols-2 gap-3 border-t border-hairline pt-6 dark:border-neutral-800',
    )
    .children(
      Option.match(older, {
        onNone: () => h.span,
        onSome: neighbor => NeighborLink(h, neighbor, false),
      }),
      Option.match(newer, {
        onNone: () => h.span,
        onSome: neighbor => NeighborLink(h, neighbor, true),
      }),
    )
}

const layoutClass = 'post-layout relative w-full'

const Article = (h: H, model: PostPageModel, post: Post) => {
  const hasRail = Array.isReadonlyArrayNonEmpty(post.toc)
  const layout = h.div.attr('data-post-layout', 'true').class(layoutClass)
  return (
    hasRail
      ? layout.onMount(
          TrackReadingProgress().pipe(
            Mount.map(progress =>
              PostPageMessage.UpdatedReadingProgress({ progress }),
            ),
          ),
        )
      : layout
  ).children(
    hasRail && ReadingRail(h, model.reading),
    h.article
      .class('min-w-0 space-y-6')
      .onMount(DitherImages())
      .children(
        MaybeCover(h, post),
        TitleRow(h, post),
        h.div
          .class(
            'reveal-prose post-prose prose prose-neutral dark:prose-invert max-w-none prose-headings:font-instrument',
          )
          .attr('data-post-body', post.slug)
          .children(
            visibleSlices(model.reveal, post.slices).map((slice, index) =>
              h.div
                .key(String(index))
                .class('post-slice')
                .attr('data-post-slice', String(index))
                .children(PostSlice(h, slice)),
            ),
          ),
        ActionBar(h, post, model.copy),
        PostNavigation(h, post),
      ),
  )
}

const bodyPlaceholderWidths: ReadonlyArray<string> = [
  'w-full',
  'w-11/12',
  'w-4/5',
  'w-full',
  'w-10/12',
  'w-2/3',
]

const PendingArticle = (h: H, summary: PostSummary) =>
  h.div
    .attrs({ 'data-post-layout': 'true', 'aria-busy': 'true' })
    .class(layoutClass)
    .children(
      h.article.class('min-w-0 space-y-6').children(
        MaybeCover(h, summary),
        TitleRow(h, summary),
        h.div.class('space-y-3 pt-2').children(
          h.span.class('sr-only').children('Loading post…'),
          bodyPlaceholderWidths.map(width =>
            h.div
              .class(
                `h-3 rounded bg-neutral-200 motion-safe:animate-pulse dark:bg-neutral-800 ${width}`,
              )
              .attr('aria-hidden', 'true'),
          ),
        ),
      ),
    )

export const PostView = (
  h: H,
  model: PostPageModel,
  summary: PostSummary,
  loaded: Option.Option<Post>,
) =>
  Option.match(loaded, {
    onNone: () =>
      model.load === 'Failed'
        ? h.p
            .class('text-neutral-600')
            .children('This post could not be loaded.')
        : PendingArticle(h, summary),
    onSome: post => Article(h, model, post),
  })
