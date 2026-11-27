import { Array, Data, Effect, Option, Schema, Stream } from 'effect'
import {
  Command,
  Dom,
  Render,
  Runtime,
  Subscription,
  type Update,
} from 'foldkit'
import { type Document, type Html, type HtmlBuilder } from 'foldkit/html'
import { UrlRequest, load } from 'foldkit/navigation'
import { defineTaggedUnion } from 'foldkit/schema'
import { modifyFields } from 'foldkit/struct'
import { Url, toString as urlToString } from 'foldkit/url'

import {
  contentScrollSelector,
  darkClassName,
  postSliceMilliseconds,
  prefersDarkQuery,
  routeLeaveMilliseconds,
  themeStorageKey,
} from './config'
import { findLoadedPost, findPost, loadPost } from './content'
import { reducedMotionQuery } from './dither/contract'
import { syncDocumentHead } from './documentHead'
import {
  GitHubContributions,
  GitHubProfile,
  contributionsUrl,
  profileUrl,
} from './github'
import { pageHeadOf } from './head'
import { Message } from './message'
import { metaForRoute } from './meta'
import { Navigation } from './navigation'
import {
  CopyState,
  CopyStatus,
  type Post,
  PostReveal,
  isRevealPending,
  revealNextSlice,
} from './post'
import {
  ProgressCommand,
  ReadingProgress,
  clampProgress,
  emptyReadingProgress,
} from './reading'
import {
  readingProgressStream,
  scrollToReadingProgress,
} from './readingBrowser'
import { AppRoute, canonicalForRoute, routePath, urlToAppRoute } from './route'
import { Theme, decodeTheme, toggleTheme } from './theme'
import { homeView } from './view/home'
import { postView } from './view/post'
import { sectionView } from './view/section'
import { notFoundBody, standardBody } from './view/shell'

// MODEL

export const ScrollTarget = defineTaggedUnion({
  Top: {},
  Fragment: { id: Schema.String },
})
export type ScrollTarget = typeof ScrollTarget.Type

export const LabLinkState = Schema.Literals(['Resting', 'Engaged'])
export type LabLinkState = typeof LabLinkState.Type

export const Model = Schema.Struct({
  route: AppRoute,
  failedPostSlug: Schema.Option(Schema.String),
  pendingScroll: Schema.Option(ScrollTarget),
  theme: Theme,
  gitHubProfile: Schema.Option(GitHubProfile),
  gitHubContributions: Schema.Option(GitHubContributions),
  gitHubFailed: Schema.Boolean,
  gitHubRequested: Schema.Boolean,
  pageGeneration: Schema.Number,
  reading: ReadingProgress,
  copy: CopyState,
  postReveal: PostReveal,
  labLink: LabLinkState,
  navigation: Navigation,
  navigationRevision: Schema.Int,
})
export type Model = typeof Model.Type

// INIT

export const initialModel = (route: AppRoute): Model =>
  Model.make({
    route,
    failedPostSlug: Option.none(),
    pendingScroll: Option.none(),
    theme: 'light',
    gitHubProfile: Option.none(),
    gitHubContributions: Option.none(),
    gitHubFailed: false,
    gitHubRequested: false,
    pageGeneration: 0,
    reading: emptyReadingProgress,
    copy: { status: CopyStatus.NotCopied(), revision: 0 },
    postReveal: PostReveal.Complete(),
    labLink: 'Resting',
    navigation: Navigation.Settled(),
    navigationRevision: 0,
  })

export const init: Runtime.RoutingApplicationInit<Model, Message> = url => ({
  model: initialModel(urlToAppRoute(url)),
  commands: [BootTheme()],
})

// COMMAND

export const NavigateInternal = Command.define('NavigateInternal', {
  args: { url: Url },
  messages: [Message.CompletedNavigateInternal],
  execute: ({ url }) =>
    Effect.sync(() => {
      window.history.pushState({}, '', urlToString(url))
    }).pipe(Effect.as(Message.CompletedNavigateInternal({ url }))),
})

const prefersReducedMotion: Effect.Effect<boolean> = Effect.try(
  () => window.matchMedia(reducedMotionQuery).matches,
).pipe(Effect.catch(() => Effect.succeed(false)))

export const WaitBeforeNavigation = Command.define('WaitBeforeNavigation', {
  args: { url: Url, revision: Schema.Int },
  messages: [Message.CompletedWaitBeforeNavigation],
  execute: ({ url, revision }) =>
    prefersReducedMotion.pipe(
      Effect.flatMap(reduced =>
        reduced ? Effect.void : Effect.sleep(routeLeaveMilliseconds),
      ),
      Effect.as(Message.CompletedWaitBeforeNavigation({ url, revision })),
    ),
})

const LoadExternal = Command.define('LoadExternal', {
  args: { href: Schema.String },
  messages: [Message.CompletedLoadExternal],
  execute: ({ href }) =>
    load(href).pipe(Effect.as(Message.CompletedLoadExternal())),
})

export const LoadPost = Command.define('LoadPost', {
  args: { slug: Schema.String },
  messages: [Message.SucceededLoadPost, Message.FailedLoadPost],
  execute: ({ slug }) =>
    Effect.tryPromise(() => loadPost(slug)).pipe(
      Effect.as(Message.SucceededLoadPost({ slug })),
      Effect.catch(() => Effect.succeed(Message.FailedLoadPost({ slug }))),
    ),
})

export const ScrollToReadingProgress = Command.define(
  'ScrollToReadingProgress',
  {
    args: { percent: Schema.Int },
    messages: [Message.CompletedScrollToReadingProgress],
    execute: ({ percent }) =>
      scrollToReadingProgress(percent).pipe(
        Effect.as(Message.CompletedScrollToReadingProgress()),
      ),
  },
)

export const CopyLink = Command.define('CopyLink', {
  args: { url: Schema.String, revision: Schema.Int },
  messages: [Message.SucceededCopyLink, Message.FailedCopyLink],
  execute: ({ url, revision }) =>
    Effect.tryPromise(() => navigator.clipboard.writeText(url)).pipe(
      Effect.as(Message.SucceededCopyLink({ revision })),
      Effect.catch(() => Effect.succeed(Message.FailedCopyLink({ revision }))),
    ),
})

export const WaitBeforeCopyReset = Command.define('WaitBeforeCopyReset', {
  args: { revision: Schema.Int },
  messages: [Message.CompletedWaitBeforeCopyReset],
  execute: ({ revision }) =>
    Effect.sleep('2 seconds').pipe(
      Effect.as(Message.CompletedWaitBeforeCopyReset({ revision })),
    ),
})

const fragmentSelector = (id: string): string => `#${CSS.escape(id)}`

const resetContentScroll = Effect.sync(() => {
  document
    .querySelector<HTMLElement>(contentScrollSelector)
    ?.scrollTo({ top: 0, left: 0, behavior: 'instant' })
})

const scrollToTarget = (target: ScrollTarget): Effect.Effect<void> =>
  ScrollTarget.match<Effect.Effect<void>>(target, {
    Top: () => Render.afterPaint.pipe(Effect.andThen(resetContentScroll)),
    Fragment: ({ id }) =>
      Dom.scrollIntoViewAfterPaint(fragmentSelector(id), {
        block: 'start',
      }).pipe(
        Effect.andThen(
          Dom.focus(fragmentSelector(id), { preventScroll: true }),
        ),
        Effect.catch(() => Effect.void),
      ),
  })

export const ScrollToTarget = Command.define('ScrollToTarget', {
  args: { target: ScrollTarget },
  messages: [Message.CompletedScrollToTarget],
  execute: ({ target }) =>
    scrollToTarget(target).pipe(Effect.as(Message.CompletedScrollToTarget())),
})

export const SyncHead = Command.define('SyncHead', {
  args: { route: AppRoute },
  messages: [Message.CompletedSyncHead],
  execute: ({ route }) =>
    Effect.sync(() => {
      syncDocumentHead(pageHeadOf(route))
    }).pipe(Effect.as(Message.CompletedSyncHead())),
})

const storedTheme: Effect.Effect<Option.Option<Theme>> = Effect.try(() =>
  localStorage.getItem(themeStorageKey),
).pipe(
  Effect.map(value => Option.flatMap(Option.fromNullishOr(value), decodeTheme)),
  Effect.catch(() => Effect.succeed(Option.none<Theme>())),
)

const systemPrefersDark: Effect.Effect<boolean> = Effect.try(
  () => window.matchMedia(prefersDarkQuery).matches,
).pipe(Effect.catch(() => Effect.succeed(false)))

export const BootTheme = Command.define('BootTheme', {
  messages: [Message.CompletedBootTheme],
  execute: storedTheme.pipe(
    Effect.flatMap(stored =>
      Option.match(stored, {
        onSome: theme => Effect.succeed(theme),
        onNone: () =>
          systemPrefersDark.pipe(
            Effect.map((dark): Theme => (dark ? 'dark' : 'light')),
          ),
      }),
    ),
    Effect.map(theme => Message.CompletedBootTheme({ theme })),
  ),
})

export const ApplyTheme = Command.define('ApplyTheme', {
  args: { theme: Theme },
  messages: [Message.CompletedApplyTheme],
  execute: ({ theme }) =>
    Effect.sync(() => {
      document.documentElement.classList.toggle(darkClassName, theme === 'dark')
    }).pipe(
      Effect.andThen(
        Effect.try(() => localStorage.setItem(themeStorageKey, theme)).pipe(
          Effect.catch(() => Effect.void),
        ),
      ),
      Effect.as(Message.CompletedApplyTheme()),
    ),
})

class GitHubRequestFailed extends Data.TaggedError('GitHubRequestFailed')<{
  readonly url: string
  readonly cause: unknown
}> {}

const fetchGitHubJson = <A, I>(url: string, schema: Schema.Codec<A, I>) =>
  Effect.tryPromise({
    try: async () => {
      const response = await fetch(url)
      if (!response.ok) {
        throw new Error(`${url} responded with ${response.status}`)
      }
      const body: unknown = await response.json()
      return body
    },
    catch: cause => new GitHubRequestFailed({ url, cause }),
  }).pipe(Effect.flatMap(Schema.decodeUnknownEffect(schema)))

export const LoadGitHubProfile = Command.define('LoadGitHubProfile', {
  messages: [
    Message.SucceededLoadGitHubProfile,
    Message.FailedLoadGitHubProfile,
  ],
  execute: fetchGitHubJson(profileUrl, GitHubProfile).pipe(
    Effect.map(profile => Message.SucceededLoadGitHubProfile({ profile })),
    Effect.catch(() => Effect.succeed(Message.FailedLoadGitHubProfile())),
  ),
})

export const LoadGitHubContributions = Command.define(
  'LoadGitHubContributions',
  {
    messages: [
      Message.SucceededLoadGitHubContributions,
      Message.FailedLoadGitHubContributions,
    ],
    execute: fetchGitHubJson(contributionsUrl, GitHubContributions).pipe(
      Effect.map(contributions =>
        Message.SucceededLoadGitHubContributions({ contributions }),
      ),
      Effect.catch(() =>
        Effect.succeed(Message.FailedLoadGitHubContributions()),
      ),
    ),
  },
)

// UPDATE

type UpdateReturn = Update.Return<Model, Message>

const isSameRoute = Schema.toEquivalence(AppRoute)

const scrollReadingTo = (model: Model, percent: number): UpdateReturn => ({
  model,
  commands: [ScrollToReadingProgress({ percent: clampProgress(percent) })],
})

const withCopyRevision = (
  model: Model,
  revision: number,
  next: () => UpdateReturn,
): UpdateReturn => (model.copy.revision === revision ? next() : { model })

const withCopyStatus = (model: Model, status: CopyStatus): Model =>
  modifyFields(model, {
    copy: copy => modifyFields(copy, { status: () => status }),
  })

const isRouteRendered = (route: AppRoute): boolean =>
  AppRoute.match(route, {
    Home: () => true,
    Section: () => true,
    NotFound: () => true,
    Post: ({ section, slug }) =>
      Option.isNone(findPost(section, slug)) ||
      Option.isSome(findLoadedPost(slug)),
  })

const revealOf = (route: AppRoute, target: ScrollTarget): PostReveal =>
  AppRoute.match<PostReveal>(route, {
    Home: () => PostReveal.Complete(),
    Section: () => PostReveal.Complete(),
    NotFound: () => PostReveal.Complete(),
    Post: () =>
      ScrollTarget.match<PostReveal>(target, {
        Top: () => PostReveal.Revealing({ shown: 1 }),
        Fragment: () => PostReveal.Complete(),
      }),
  })

const routeUpdate = (
  model: Model,
  route: AppRoute,
  target: ScrollTarget,
): UpdateReturn => {
  const routed = modifyFields(model, {
    route: () => route,
    pageGeneration: generation => generation + 1,
    reading: () => emptyReadingProgress,
    copy: () => ({
      status: CopyStatus.NotCopied(),
      revision: model.copy.revision + 1,
    }),
    postReveal: () => revealOf(route, target),
    labLink: () => 'Resting',
    navigation: () => Navigation.Settled(),
    navigationRevision: revision => revision + 1,
  })
  const headCommand = SyncHead({ route })
  return AppRoute.match<UpdateReturn>(route, {
    Home: () => ({ model: routed, commands: [headCommand] }),
    Section: () => ({ model: routed, commands: [headCommand] }),
    NotFound: () => ({ model: routed, commands: [headCommand] }),
    Post: ({ section, slug }) =>
      Option.match(findPost(section, slug), {
        onNone: () => ({ model: routed, commands: [headCommand] }),
        onSome: () =>
          Option.match(findLoadedPost(slug), {
            onNone: () => ({
              model: routed,
              commands: [headCommand, LoadPost({ slug })],
            }),
            onSome: () => ({ model: routed, commands: [headCommand] }),
          }),
      }),
  })
}

const scrollTargetOf = (url: Url): ScrollTarget =>
  Option.match(url.hash, {
    onNone: () => ScrollTarget.Top(),
    onSome: hash => {
      const id = decodeFragment(hash)
      return id === '' ? ScrollTarget.Top() : ScrollTarget.Fragment({ id })
    },
  })

const decodeFragment = (fragment: string): string => {
  try {
    return decodeURIComponent(fragment)
  } catch {
    return fragment
  }
}

const followedLinkUpdate = (model: Model, url: Url): UpdateReturn => {
  const target = scrollTargetOf(url)
  const navigated = routeUpdate(model, urlToAppRoute(url), target)
  const isRendered = isRouteRendered(navigated.model.route)
  const scrollsNow = ScrollTarget.match(target, {
    Top: () => true,
    Fragment: () => isRendered,
  })
  const scrollCommands = scrollsNow ? [ScrollToTarget({ target })] : []
  return {
    model: modifyFields(navigated.model, {
      pendingScroll: () => (scrollsNow ? Option.none() : Option.some(target)),
    }),
    commands: [...(navigated.commands ?? []), ...scrollCommands],
  }
}

export const update = (model: Model, message: Message) =>
  Message.match<UpdateReturn>(message, {
    ClickedLink: ({ request }) =>
      UrlRequest.match<UpdateReturn>(request, {
        Internal: ({ url }) => {
          const revision = model.navigationRevision + 1
          return isSameRoute(urlToAppRoute(url), model.route)
            ? {
                model: modifyFields(model, {
                  navigation: () => Navigation.Settled(),
                  navigationRevision: () => revision,
                }),
                commands: [NavigateInternal({ url })],
              }
            : {
                model: modifyFields(model, {
                  navigation: () => Navigation.Leaving({ url, revision }),
                  navigationRevision: () => revision,
                }),
                commands: [WaitBeforeNavigation({ url, revision })],
              }
        },
        External: ({ href }) => ({
          model,
          commands: [LoadExternal({ href })],
        }),
      }),
    ChangedUrl: ({ url }) =>
      routeUpdate(
        modifyFields(model, { pendingScroll: () => Option.none() }),
        urlToAppRoute(url),
        scrollTargetOf(url),
      ),
    CompletedWaitBeforeNavigation: ({ url, revision }) =>
      Navigation.match<UpdateReturn>(model.navigation, {
        Settled: () => ({ model }),
        Leaving: leaving =>
          leaving.revision === revision
            ? { model, commands: [NavigateInternal({ url })] }
            : { model },
      }),
    CompletedNavigateInternal: ({ url }) => followedLinkUpdate(model, url),
    CompletedLoadExternal: () => ({ model }),
    CompletedDitherImages: () => ({ model }),
    ElapsedPostSliceInterval: () => ({
      model: modifyFields(model, {
        postReveal: reveal =>
          Option.match(loadedPostOf(model.route), {
            onNone: () => reveal,
            onSome: post => revealNextSlice(reveal, post.slices),
          }),
      }),
    }),
    CompletedSeaFooter: () => ({ model }),
    CompletedHollowMark: () => ({ model }),
    CompletedRandomScribble: () => ({ model }),
    EnteredLabLink: () => ({
      model: modifyFields(model, { labLink: () => 'Engaged' }),
    }),
    LeftLabLink: () => ({
      model: modifyFields(model, { labLink: () => 'Resting' }),
    }),
    CompletedScrollToTarget: () => ({ model }),
    CompletedSyncHead: () => ({ model }),
    UpdatedReadingProgress: ({ progress }) => ({
      model: modifyFields(model, { reading: () => progress }),
    }),
    PressedReadingProgressKey: ({ command }) =>
      ProgressCommand.match<UpdateReturn>(command, {
        AdjustBy: ({ delta }) =>
          scrollReadingTo(model, model.reading.percent + delta),
        SelectAt: ({ percent }) => scrollReadingTo(model, percent),
      }),
    ClickedReadingTick: ({ percent }) => scrollReadingTo(model, percent),
    CompletedScrollToReadingProgress: () => ({ model }),
    ClickedCopyLink: () => {
      const revision = model.copy.revision + 1
      return {
        model: modifyFields(model, {
          copy: () => ({ status: CopyStatus.NotCopied(), revision }),
        }),
        commands: [CopyLink({ url: canonicalForRoute(model.route), revision })],
      }
    },
    SucceededCopyLink: ({ revision }) =>
      withCopyRevision(model, revision, () => ({
        model: withCopyStatus(model, CopyStatus.Copied()),
        commands: [WaitBeforeCopyReset({ revision })],
      })),
    FailedCopyLink: ({ revision }) =>
      withCopyRevision(model, revision, () => ({
        model: withCopyStatus(model, CopyStatus.NotCopied()),
      })),
    CompletedWaitBeforeCopyReset: ({ revision }) =>
      withCopyRevision(model, revision, () => ({
        model: withCopyStatus(model, CopyStatus.NotCopied()),
      })),
    SucceededLoadPost: () => {
      const loaded = modifyFields(model, {
        failedPostSlug: () => Option.none(),
      })
      return Option.match(model.pendingScroll, {
        onNone: () => ({ model: loaded }),
        onSome: target =>
          isRouteRendered(loaded.route)
            ? {
                model: modifyFields(loaded, {
                  pendingScroll: () => Option.none(),
                }),
                commands: [ScrollToTarget({ target })],
              }
            : { model: loaded },
      })
    },
    FailedLoadPost: ({ slug }) => ({
      model: modifyFields(model, { failedPostSlug: () => Option.some(slug) }),
    }),
    ToggledTheme: () => {
      const theme = toggleTheme(model.theme)
      return {
        model: modifyFields(model, { theme: () => theme }),
        commands: [ApplyTheme({ theme })],
      }
    },
    CompletedBootTheme: ({ theme }) => ({
      model: modifyFields(model, { theme: () => theme }),
    }),
    CompletedApplyTheme: () => ({ model }),
    EngagedGitHubPreview: () =>
      model.gitHubRequested
        ? { model }
        : {
            model: modifyFields(model, { gitHubRequested: () => true }),
            commands: [LoadGitHubProfile(), LoadGitHubContributions()],
          },
    SucceededLoadGitHubProfile: ({ profile }) => ({
      model: modifyFields(model, { gitHubProfile: () => Option.some(profile) }),
    }),
    FailedLoadGitHubProfile: () => ({
      model: modifyFields(model, { gitHubFailed: () => true }),
    }),
    SucceededLoadGitHubContributions: ({ contributions }) => ({
      model: modifyFields(model, {
        gitHubContributions: () => Option.some(contributions),
      }),
    }),
    FailedLoadGitHubContributions: () => ({
      model: modifyFields(model, { gitHubFailed: () => true }),
    }),
  })

// SUBSCRIPTION

const loadedPostOf = (route: AppRoute): Option.Option<Post> =>
  AppRoute.match<Option.Option<Post>>(route, {
    Home: () => Option.none(),
    Section: () => Option.none(),
    NotFound: () => Option.none(),
    Post: ({ slug }) => findLoadedPost(slug),
  })

const isRevealingPost = (model: Model): boolean =>
  Option.exists(loadedPostOf(model.route), post =>
    isRevealPending(model.postReveal, post.slices),
  )

const hasReadingRail = (model: Model): boolean =>
  AppRoute.match(model.route, {
    Home: () => false,
    Section: () => false,
    NotFound: () => false,
    Post: ({ slug }) =>
      Option.exists(findLoadedPost(slug), post =>
        Array.isReadonlyArrayNonEmpty(post.toc),
      ),
  })

export const subscriptions = Subscription.make<Model, Message>()(entry => ({
  readingProgress: entry(
    { pageGeneration: Schema.Number, hasReadingRail: Schema.Boolean },
    {
      modelToDependencies: model => ({
        pageGeneration: model.pageGeneration,
        hasReadingRail: hasReadingRail(model),
      }),
      dependenciesToStream: () =>
        readingProgressStream.pipe(
          Stream.map(progress => Message.UpdatedReadingProgress({ progress })),
        ),
    },
  ),
  postReveal: entry(
    { pageGeneration: Schema.Number, isRevealing: Schema.Boolean },
    {
      modelToDependencies: model => ({
        pageGeneration: model.pageGeneration,
        isRevealing: isRevealingPost(model),
      }),
      dependenciesToStream: ({ isRevealing }) =>
        isRevealing
          ? Stream.tick(postSliceMilliseconds).pipe(
              Stream.drop(1),
              Stream.map(() => Message.ElapsedPostSliceInterval()),
            )
          : Stream.empty,
    },
  ),
}))

// PRELOAD

export const preloadRoute = (route: AppRoute): Promise<void> =>
  AppRoute.match(route, {
    Home: () => Promise.resolve(),
    Section: () => Promise.resolve(),
    NotFound: () => Promise.resolve(),
    Post: ({ section, slug }) =>
      Option.match(findPost(section, slug), {
        onNone: () => Promise.resolve(),
        onSome: () => loadPost(slug),
      }),
  })

// VIEW

const bodyOf = (model: Model, h: HtmlBuilder<Message>): Html =>
  AppRoute.match<Html>(model.route, {
    Home: () => standardBody(model, homeView(model, h), h),
    Section: ({ section }) => standardBody(model, sectionView(section, h), h),
    Post: ({ section, slug }) =>
      Option.match(findPost(section, slug), {
        onNone: () => notFoundBody(routePath(model.route), h),
        onSome: summary => standardBody(model, postView(model, summary, h), h),
      }),
    NotFound: ({ path }) => notFoundBody(path, h),
  })

export const documentOf = (model: Model): Omit<Document, 'body'> => {
  const canonical = canonicalForRoute(model.route)
  return {
    title: metaForRoute(model.route).title,
    lang: 'en',
    canonical,
    ogUrl: canonical,
  }
}

export const view = (model: Model, h: HtmlBuilder<Message>): Document => ({
  ...documentOf(model),
  body: bodyOf(model, h),
})
