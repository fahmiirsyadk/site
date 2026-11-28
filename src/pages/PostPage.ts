import { Effect, Option, Schema, Stream } from 'effect'

import { Command, Subscription } from '@effect/ui'
import { Html } from '@effect/ui/html'

import { postSliceMilliseconds } from '../config.ts'
import { findLoadedPost, loadPost } from '../content.ts'
import { afterPaint } from '../paint.ts'
import {
  type CopyState,
  CopyStatus,
  PostReveal,
  isRevealPending,
  revealNextSlice,
} from '../post.ts'
import {
  ProgressCommand,
  clampProgress,
  emptyReadingProgress,
} from '../reading.ts'
import { scrollToReadingProgress } from '../readingBrowser.ts'
import { canonicalForRoute, postRoute } from '../route.ts'
import { PostView } from '../view/post.ts'
import {
  PostPageEvents,
  PostPageMessage,
  PostPageModel,
  PostPageProps,
} from './PostPageSchema.ts'

// COMMAND

export const LoadPost = Command.make(
  'LoadPost',
  { args: { slug: Schema.String } },
  ({ slug }) =>
    Effect.tryPromise(() => loadPost(slug)).pipe(
      Effect.match({
        onSuccess: () => PostPageMessage.SucceededLoadPost(),
        onFailure: () => PostPageMessage.FailedLoadPost(),
      }),
    ),
)

const decodeFragment = (fragment: string): string => {
  try {
    return decodeURIComponent(fragment)
  } catch {
    return fragment
  }
}

export const ReadFragment = Command.make('ReadFragment', {}, () =>
  Effect.sync(() => {
    const id = decodeFragment(window.location.hash.slice(1))
    return PostPageMessage.CompletedReadFragment({
      fragment: id === '' ? null : id,
    })
  }),
)

export const ScrollToFragment = Command.make(
  'ScrollToFragment',
  { args: { id: Schema.String } },
  ({ id }) =>
    afterPaint.pipe(
      Effect.andThen(
        Effect.sync(() => {
          const target = document.getElementById(id)
          target?.scrollIntoView({ block: 'start' })
          target?.focus({ preventScroll: true })
        }),
      ),
    ),
)

export const ScrollToReadingProgress = Command.make(
  'ScrollToReadingProgress',
  { args: { percent: Schema.Int } },
  ({ percent }) => scrollToReadingProgress(percent),
)

export const CopyLink = Command.make(
  'CopyLink',
  { args: { url: Schema.String, revision: Schema.Int } },
  ({ url, revision }) =>
    Effect.tryPromise(() => navigator.clipboard.writeText(url)).pipe(
      Effect.match({
        onSuccess: () => PostPageMessage.SucceededCopyLink({ revision }),
        onFailure: () => PostPageMessage.FailedCopyLink({ revision }),
      }),
    ),
)

export const WaitBeforeCopyReset = Command.make(
  'WaitBeforeCopyReset',
  { args: { revision: Schema.Int } },
  ({ revision }) =>
    Effect.sleep('2 seconds').pipe(
      Effect.as(PostPageMessage.CompletedWaitBeforeCopyReset({ revision })),
    ),
)

// COMPONENT

const PostPageDef = Html.component({
  name: 'PostPage',
  props: PostPageProps,
  model: PostPageModel,
  message: PostPageMessage,
  events: PostPageEvents,
})

const openingReveal = (initialReveal: boolean): PostReveal =>
  initialReveal ? PostReveal.Revealing({ shown: 1 }) : PostReveal.Complete()

const scrollReadingTo = (percent: number) =>
  ScrollToReadingProgress.make({ percent: clampProgress(percent) }).pipe(
    Command.asNoop,
  )

const withCopyStatus =
  (status: CopyStatus) =>
  (copy: CopyState): CopyState => ({ ...copy, status })

const isRevealing = (model: PostPageModel, slug: string): boolean =>
  model.load === 'Loaded' &&
  Option.exists(findLoadedPost(slug), post =>
    isRevealPending(model.reveal, post.slices),
  )

export const PostPage = PostPageDef.make({
  init: $ => {
    const loaded = Option.isSome(findLoadedPost($.props.summary.slug))
    const model: PostPageModel = {
      load: loaded ? 'Loaded' : 'Loading',
      reveal: openingReveal($.props.initialReveal),
      reading: emptyReadingProgress,
      copy: { status: CopyStatus.NotCopied(), revision: 0 },
    }
    if (!loaded) {
      return $.set(model).run(LoadPost.make({ slug: $.props.summary.slug }))
    }
    return $.props.initialReveal ? $.set(model).run(ReadFragment.make()) : model
  },
  update: {
    SucceededLoadPost: $ =>
      $.evolve({ load: 'Loaded' }).run(ReadFragment.make()),
    FailedLoadPost: $ => $.evolve({ load: 'Failed' }),
    CompletedReadFragment: ($, { fragment }) =>
      fragment === null
        ? $.model
        : $.evolve({ reveal: PostReveal.Complete() }).run(
            ScrollToFragment.make({ id: fragment }).pipe(Command.asNoop),
          ),
    ElapsedPostSliceInterval: $ =>
      Option.match(findLoadedPost($.props.summary.slug), {
        onNone: () => $.model,
        onSome: post =>
          $.evolve({ reveal: reveal => revealNextSlice(reveal, post.slices) }),
      }),
    UpdatedReadingProgress: ($, { progress }) =>
      $.evolve({ reading: progress }),
    PressedReadingProgressKey: ($, { command }) =>
      $.run(
        scrollReadingTo(
          ProgressCommand.match(command, {
            AdjustBy: ({ delta }) => $.model.reading.percent + delta,
            SelectAt: ({ percent }) => percent,
          }),
        ),
      ),
    ClickedReadingTick: ($, { percent }) => $.run(scrollReadingTo(percent)),
    ClickedCopyLink: $ => {
      const revision = $.model.copy.revision + 1
      return $.evolve({
        copy: { status: CopyStatus.NotCopied(), revision },
      }).run(
        CopyLink.make({
          url: canonicalForRoute(
            postRoute($.props.summary.section, $.props.summary.slug),
          ),
          revision,
        }),
      )
    },
    SucceededCopyLink: ($, { revision }) =>
      $.model.copy.revision === revision
        ? $.evolve({ copy: withCopyStatus(CopyStatus.Copied()) }).run(
            WaitBeforeCopyReset.make({ revision }),
          )
        : $.model,
    FailedCopyLink: ($, { revision }) =>
      $.model.copy.revision === revision
        ? $.evolve({ copy: withCopyStatus(CopyStatus.NotCopied()) })
        : $.model,
    CompletedWaitBeforeCopyReset: ($, { revision }) =>
      $.model.copy.revision === revision
        ? $.evolve({ copy: withCopyStatus(CopyStatus.NotCopied()) })
        : $.model,
    ClickedInternalLink: ($, { route }) =>
      $.emit(PostPageEvents.RequestedNavigation({ route })),
  },
  subscriptions: ({ model, props }) => [
    isRevealing(model, props.summary.slug) &&
      Subscription.make('postReveal', true, () =>
        Stream.tick(postSliceMilliseconds).pipe(
          Stream.drop(1),
          Stream.map(() => PostPageMessage.ElapsedPostSliceInterval()),
        ),
      ),
  ],
  view: (h, model) =>
    PostView(
      h,
      model,
      h.props.summary,
      model.load === 'Loaded'
        ? findLoadedPost(h.props.summary.slug)
        : Option.none(),
    ),
})
