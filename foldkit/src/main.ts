import { Effect, Option, Schema } from 'effect'
import { Command, Mount, Runtime, type Update } from 'foldkit'
import { type Document, type Html, type HtmlBuilder } from 'foldkit/html'
import { defineMessageUnion } from 'foldkit/message'
import { UrlRequest, load, pushUrl } from 'foldkit/navigation'
import { modifyFields } from 'foldkit/struct'
import { Url, toString as urlToString } from 'foldkit/url'

import { brandMark, siteName, siteUrl } from './config'
import {
  findLoadedPost,
  findPost,
  loadPost,
  neighboringPosts,
  publishedPosts,
} from './content'
import { attachDitheredImages } from './dither/article'
import { type Post, type PostSummary } from './post'
import { AppRoute, routePath, urlToAppRoute } from './route'

// MODEL

export const Model = Schema.Struct({
  route: AppRoute,
  failedPostSlug: Schema.Option(Schema.String),
})
export type Model = typeof Model.Type

// MESSAGE

export const Message = defineMessageUnion({
  ClickedLink: { request: UrlRequest },
  ChangedUrl: { url: Url },
  CompletedNavigateInternal: {},
  CompletedLoadExternal: {},
  CompletedDitherImages: {},
  SucceededLoadPost: { slug: Schema.String },
  FailedLoadPost: { slug: Schema.String },
})

export type Message = typeof Message.Type

// INIT

export const init: Runtime.RoutingApplicationInit<Model, Message> = url => ({
  model: Model.make({
    route: urlToAppRoute(url),
    failedPostSlug: Option.none(),
  }),
})

// COMMAND

const NavigateInternal = Command.define('NavigateInternal', {
  args: { url: Schema.String },
  messages: [Message.CompletedNavigateInternal],
  execute: ({ url }) =>
    pushUrl(url).pipe(Effect.as(Message.CompletedNavigateInternal())),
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

// MOUNT
export const DitherImages = Mount.define('DitherImages', {
  messages: [Message.CompletedDitherImages],
  execute: ({ element }) =>
    attachDitheredImages(element).pipe(
      Effect.as(Message.CompletedDitherImages()),
    ),
})

// UPDATE

type UpdateReturn = Update.Return<Model, Message>

const routeUpdate = (model: Model, route: AppRoute): UpdateReturn => {
  const routed = modifyFields(model, { route: () => route })
  return AppRoute.match<UpdateReturn>(route, {
    Home: () => ({ model: routed }),
    NotFound: () => ({ model: routed }),
    Post: ({ section, slug }) =>
      Option.match(findPost(section, slug), {
        onNone: () => ({ model: routed }),
        onSome: () =>
          Option.match(findLoadedPost(slug), {
            onNone: () => ({ model: routed, commands: [LoadPost({ slug })] }),
            onSome: () => ({ model: routed }),
          }),
      }),
  })
}

export const update = (model: Model, message: Message) =>
  Message.match<UpdateReturn>(message, {
    ClickedLink: ({ request }) =>
      UrlRequest.match<UpdateReturn>(request, {
        Internal: ({ url }) => ({
          model,
          commands: [NavigateInternal({ url: urlToString(url) })],
        }),
        External: ({ href }) => ({
          model,
          commands: [LoadExternal({ href })],
        }),
      }),
    ChangedUrl: ({ url }) => routeUpdate(model, urlToAppRoute(url)),
    CompletedNavigateInternal: () => ({ model }),
    CompletedLoadExternal: () => ({ model }),
    CompletedDitherImages: () => ({ model }),
    SucceededLoadPost: () => ({
      model: modifyFields(model, { failedPostSlug: () => Option.none() }),
    }),
    FailedLoadPost: ({ slug }) => ({
      model: modifyFields(model, { failedPostSlug: () => Option.some(slug) }),
    }),
  })

// PRELOAD

export const preloadRoute = (route: AppRoute): Promise<void> =>
  AppRoute.match(route, {
    Home: () => Promise.resolve(),
    NotFound: () => Promise.resolve(),
    Post: ({ section, slug }) =>
      Option.match(findPost(section, slug), {
        onNone: () => Promise.resolve(),
        onSome: () => loadPost(slug),
      }),
  })

// VIEW

const absoluteUrl = (path: string): string => `${siteUrl}${path}`

const documentTitle = (pageTitle: string): string =>
  `${pageTitle} | ${siteName}`

const postPath = (summary: PostSummary): string =>
  routePath(AppRoute.Post({ section: summary.section, slug: summary.slug }))

const headerView = (h: HtmlBuilder<Message>): Html =>
  h.header(
    [h.Class('flex items-center justify-between')],
    [
      h.a(
        [
          h.Href(routePath(AppRoute.Home())),
          h.Class('font-instrument text-2xl text-ink'),
        ],
        [brandMark],
      ),
    ],
  )

const pageShell = (h: HtmlBuilder<Message>, content: Html): Html =>
  h.main(
    [h.Class('mx-auto grid min-h-screen max-w-3xl content-start gap-10 p-8')],
    [headerView(h), content],
  )

const listedPostView = (post: PostSummary, h: HtmlBuilder<Message>): Html =>
  h.keyed('li')(
    post.slug,
    [h.Class('border-b border-hairline pb-4 dark:border-neutral-800')],
    [
      h.a(
        [
          h.Href(postPath(post)),
          h.Class('group flex items-baseline gap-3 no-underline'),
        ],
        [
          h.span(
            [
              h.Class(
                'shrink-0 text-[12px] text-neutral-600 dark:text-neutral-400',
              ),
            ],
            [post.dateLabel],
          ),
          h.span(
            [
              h.Class(
                'font-instrument text-xl text-ink group-hover:text-coral dark:text-neutral-200',
              ),
            ],
            [post.title],
          ),
        ],
      ),
    ],
  )

const homeView = (h: HtmlBuilder<Message>): Html =>
  h.section(
    [h.Class('grid gap-6')],
    [
      h.ul(
        [h.Class('grid gap-4')],
        publishedPosts.map(post => listedPostView(post, h)),
      ),
    ],
  )

const coverView = (
  post: Post,
  banner: string,
  h: HtmlBuilder<Message>,
): Html => {
  const mediaPath = banner.split(/[?#]/, 1)[0]?.toLowerCase() ?? ''
  if (mediaPath.endsWith('.mp4')) {
    return h.div(
      [h.Class('post-cover overflow-hidden rounded-lg')],
      [
        h.video([
          h.Src(banner),
          h.Autoplay(true),
          h.Muted(true),
          h.Loop(true),
          h.Playsinline(true),
          h.Preload('metadata'),
          h.AriaLabel(post.title),
          h.Class('post-cover-media'),
        ]),
      ],
    )
  }
  if (mediaPath.endsWith('.gif')) {
    return h.div(
      [h.Class('post-cover overflow-hidden rounded-lg')],
      [
        h.img([
          h.Src(banner),
          h.Alt(post.title),
          h.Loading('eager'),
          h.Class('post-cover-media'),
        ]),
      ],
    )
  }
  return h.div(
    [
      h.DataAttribute('dithered-image', ''),
      h.Class('dithered-image relative overflow-hidden post-cover rounded-lg'),
    ],
    [
      h.img([
        h.Src(banner),
        h.Alt(post.title),
        h.DataAttribute('dithered-source', ''),
        h.Loading('eager'),
        h.Class(
          'dithered-image-source absolute inset-0 h-full w-full object-cover',
        ),
      ]),
      h.canvas([
        h.AriaHidden(true),
        h.DataAttribute('dithered-canvas', ''),
        h.Class('cover-canvas block h-full w-full'),
      ]),
    ],
  )
}

const titleRowView = (post: Post, h: HtmlBuilder<Message>): Html =>
  h.div(
    [
      h.Class(
        'flex w-full min-w-0 items-center gap-3 text-[12px] leading-[1.7]',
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
  h.a(
    [
      h.Href(postPath(neighbor)),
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
  )

const postNavigationView = (
  summary: PostSummary,
  h: HtmlBuilder<Message>,
): Html => {
  const { older, newer } = neighboringPosts(summary)
  return h.nav(
    [
      h.AriaLabel('Post navigation'),
      h.Class(
        'mt-12 grid grid-cols-2 gap-3 border-t border-hairline pt-6 dark:border-neutral-800',
      ),
    ],
    [
      Option.match(older, {
        onNone: () => h.empty,
        onSome: neighbor => neighborLinkView(neighbor, false, h),
      }),
      Option.match(newer, {
        onNone: () => h.empty,
        onSome: neighbor => neighborLinkView(neighbor, true, h),
      }),
    ],
  )
}

const articleView = (post: Post, h: HtmlBuilder<Message>): Html =>
  h.div(
    [
      h.DataAttribute('post-layout', 'true'),
      h.Class('post-layout relative w-full'),
    ],
    [
      h.article(
        [h.Class('min-w-0 space-y-6'), h.OnMount(DitherImages())],
        [
          Option.match(post.banner, {
            onNone: () => h.empty,
            onSome: banner => coverView(post, banner, h),
          }),
          titleRowView(post, h),
          h.div([
            h.Class(
              'post-prose prose prose-neutral dark:prose-invert max-w-none prose-headings:font-instrument',
            ),
            h.InnerHTML(post.html),
          ]),
          postNavigationView(post, h),
        ],
      ),
    ],
  )

const postPageView = (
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
        : h.p([h.Class('text-neutral-600')], ['Loading post…']),
    onSome: post => articleView(post, h),
  })
}

const notFoundView = (path: string, h: HtmlBuilder<Message>): Html =>
  h.section(
    [h.Class('grid gap-4')],
    [
      h.h1(
        [h.Id('page-title'), h.Class('text-4xl font-bold text-ink')],
        ['Not found'],
      ),
      h.p([], [`No page exists at ${path}.`]),
    ],
  )

const routeDocument = (model: Model, h: HtmlBuilder<Message>): Document =>
  AppRoute.match<Document>(model.route, {
    Home: () => ({
      title: siteName,
      canonical: absoluteUrl(routePath(AppRoute.Home())),
      body: pageShell(h, homeView(h)),
    }),
    Post: ({ section, slug }) =>
      Option.match(findPost(section, slug), {
        onNone: () => notFoundDocument(routePath(model.route), h),
        onSome: summary => postDocument(model, summary, h),
      }),
    NotFound: ({ path }) => notFoundDocument(path, h),
  })

const postDocument = (
  model: Model,
  summary: PostSummary,
  h: HtmlBuilder<Message>,
): Document => ({
  title: documentTitle(summary.title),
  canonical: absoluteUrl(postPath(summary)),
  body: pageShell(h, postPageView(model, summary, h)),
})

const notFoundDocument = (path: string, h: HtmlBuilder<Message>): Document => ({
  title: documentTitle('Not found'),
  body: pageShell(h, notFoundView(path, h)),
})

export const view = (model: Model, h: HtmlBuilder<Message>): Document =>
  routeDocument(model, h)
