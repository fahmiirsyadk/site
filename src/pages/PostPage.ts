import { Effect, Option, Schema, Stream } from 'effect'

import { Command, Subscription } from '@effect/ui'
import { Html } from '@effect/ui/html'

import * as PostCommand from '../../ps/output/Site.PostCommand/index.js'
import { scrollToReadingProgress } from '../../ps/output/Site.ReadingBrowser/index.js'
import { postView } from '../../ps/output/Site.View.Post/index.js'
import { postSliceMilliseconds } from '../config.ts'
import { findLoadedPost, neighboringPosts } from '../content.ts'
import {
  type CopyState,
  CopyStatus,
  PostReveal,
  isRevealPending,
  revealNextSlice,
} from '../post.ts'
import {
  ProgressCommand,
  type ReadingProgress,
  clampProgress,
  emptyReadingProgress,
} from '../reading.ts'
import { type AppRoute, canonicalForRoute, postRoute } from '../route.ts'
import {
  PostPageEvents,
  PostPageMessage,
  PostPageModel,
  PostPageProps,
} from './PostPageSchema.ts'

const loadPost: (slug: string) => Effect.Effect<PostPageMessage> =
  PostCommand.loadPost

const readFragment: Effect.Effect<PostPageMessage> = PostCommand.readFragment

const scrollToFragment: (id: string) => Effect.Effect<void> =
  PostCommand.scrollToFragment

const copyLink: (
  url: string,
  revision: number,
) => Effect.Effect<PostPageMessage> = PostCommand.copyLink

const waitBeforeCopyReset: (
  revision: number,
) => Effect.Effect<PostPageMessage> = PostCommand.waitBeforeCopyReset

export const LoadPost = Command.make(
  'LoadPost',
  { args: { slug: Schema.String } },
  ({ slug }) => loadPost(slug),
)

export const ReadFragment = Command.make('ReadFragment', {}, () => readFragment)

export const ScrollToFragment = Command.make(
  'ScrollToFragment',
  { args: { id: Schema.String } },
  ({ id }) => scrollToFragment(id),
)

export const ScrollToReadingProgress = Command.make(
  'ScrollToReadingProgress',
  { args: { percent: Schema.Int } },
  ({ percent }) => scrollToReadingProgress(percent),
)

export const CopyLink = Command.make(
  'CopyLink',
  { args: { url: Schema.String, revision: Schema.Int } },
  ({ url, revision }) => copyLink(url, revision),
)

export const WaitBeforeCopyReset = Command.make(
  'WaitBeforeCopyReset',
  { args: { revision: Schema.Int } },
  ({ revision }) => waitBeforeCopyReset(revision),
)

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

const postMessages = {
  navigate: (route: AppRoute) => PostPageMessage.ClickedInternalLink({ route }),
  clickedTick: (percent: number) =>
    PostPageMessage.ClickedReadingTick({ percent }),
  pressedKey: (command: ProgressCommand) =>
    PostPageMessage.PressedReadingProgressKey({ command }),
  clickedCopyLink: PostPageMessage.ClickedCopyLink(),
  updatedProgress: (progress: ReadingProgress) =>
    PostPageMessage.UpdatedReadingProgress({ progress }),
}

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
    postView(h)(postMessages)(model)(h.props.summary)(
      neighboringPosts(h.props.summary),
    )(
      model.load === 'Loaded'
        ? findLoadedPost(h.props.summary.slug)
        : Option.none(),
    ),
})
