import { Array } from 'effect'

import { Mount } from '@effect/ui'
import { type Html } from '@effect/ui/html'

import {
  attachScribble,
  scribbleKey,
  scribblePathKey,
} from '../../ps/output/Site.ScribbleWidget/index.js'
import {
  emailAddress,
  githubAvatarUrl,
  githubDisplayName,
  githubLocation,
  githubProfileUrl,
  githubUsername,
} from '../config.ts'
import { publishedPosts } from '../content.ts'
import { GitHubStatus } from '../github.ts'
import { HomePageMessage } from '../pages/HomePageSchema.ts'
import { attachedStream } from '../paint.ts'
import { type PostSummary } from '../post.ts'
import { postRoute } from '../route.ts'
import { GithubIcon, MailIcon } from './icons.ts'
import { InternalLink } from './link.ts'

type H = Html.H<HomePageMessage>

export const RandomScribble = Mount.makeStream(
  'RandomScribble',
  {},
  (node: HTMLElement) => attachedStream(node, attachScribble),
)

const ThinkingAbout = (h: H) =>
  h.span
    .attr(`data-${scribbleKey}`, 'true')
    .class('thinking-scribble')
    .onMount(RandomScribble())
    .children(
      h.span.class('thinking-scribble-text').children('thinking about'),
      h.svg
        .attrs({
          'aria-hidden': 'true',
          viewBox: '0 0 132 72',
          class: 'thinking-scribble-svg',
        })
        .children(
          h.path.attrs({
            [`data-${scribblePathKey}`]: 'true',
            d: 'M8 38Q12 8 43 12 76 16 57 45 38 70 20 48 0 24 47 6 92-4 111 25 128 52 83 51 35 49 61 13 84-12 105 36 118 72 68 61 17 50 31 17 41-8 79 17 112 38 75 66 35 82 14 43-2 13 49 20 103 27 88 55 73 78 42 47 12 17 55 5 98-5 119 31 129 60 82 42 37 24 47 59 55 79 91 53 122 32 97 14 71-4 28 31 5 54 52 67 100 76 109 38 116 6 66 25 22 43 41 8 62-10 89 30 108 58 65 55 26 52 21 31 17 9 60 16 104 22 93 48 80 70 48 40 22 15 71 7 116 1 119 39 120 68 72 48 29 31 8 38',
            stroke: 'currentColor',
            'stroke-width': '5.5',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            class: 'thinking-scribble-path',
          }),
        ),
    )

const strongClass = 'font-semibold text-neutral-600 dark:text-neutral-300'

const Activity = (h: H, status: GitHubStatus) =>
  GitHubStatus.match(status, {
    Loading: () =>
      h.span.class(
        'mt-3 block h-14 w-full animate-pulse rounded-sm bg-neutral-100 dark:bg-neutral-800',
      ),
    Failed: () =>
      h.span
        .class('mt-3 block text-[10px] text-neutral-400')
        .children('GitHub activity is unavailable.'),
    Ready: ({ activity }) =>
      h.span.children(
        h.span
          .class(
            'github-contribution-grid mt-3 grid w-full grid-flow-col grid-rows-4 gap-[2px]',
          )
          .children(
            activity.levels.map(level =>
              h.i
                .attr('data-level', String(level))
                .class(
                  'github-contribution block aspect-square w-full rounded-[1px]',
                ),
            ),
          ),
        h.span
          .class('mt-2 flex items-center gap-1.5 text-[10px] text-neutral-400')
          .children(
            h.span.children(
              h.strong
                .class(strongClass)
                .children(String(activity.contributions)),
              ' contributions',
            ),
            h.span.attr('aria-hidden', 'true').children('·'),
            h.span.children(
              h.strong.class(strongClass).children(String(activity.followers)),
              ' followers',
            ),
          ),
      ),
  })

const GitHubCard = (h: H, status: GitHubStatus) =>
  h.span
    .class('github-preview group/github relative inline-block')
    .on('mouseenter', HomePageMessage.EngagedGitHubPreview())
    .children(
      h.a
        .attrs({ href: githubProfileUrl, target: '_blank', rel: 'noreferrer' })
        .on('focus', HomePageMessage.EngagedGitHubPreview())
        .class(
          'underline decoration-dotted decoration-neutral-400 underline-offset-4 hover:text-coral',
        )
        .children(GithubIcon(h), h.span.class('ml-1').children('GitHub')),
      h.span
        .class(
          'github-preview-card pointer-events-none absolute bottom-[calc(100%+0.6rem)] left-1/2 z-30 w-52 rounded-md border border-neutral-200 bg-white p-3 text-left opacity-0 shadow-lg transition duration-200 group-hover/github:pointer-events-auto group-hover/github:opacity-100 group-focus-within/github:pointer-events-auto group-focus-within/github:opacity-100 dark:border-neutral-700 dark:bg-neutral-900',
        )
        .children(
          h.span
            .class('flex items-center gap-2.5')
            .children(
              h.img
                .attrs({ src: githubAvatarUrl, alt: '' })
                .class('h-8 w-8 rounded-full'),
              h.span
                .class('flex min-w-0 flex-col leading-tight')
                .children(
                  h.strong
                    .class('text-[12px] text-ink dark:text-neutral-100')
                    .children(githubDisplayName),
                  h.span
                    .class('text-[10px] text-neutral-400')
                    .children(`@${githubUsername} · ${githubLocation}`),
                ),
            ),
          Activity(h, status),
        ),
    )

const Introduction = (h: H, status: GitHubStatus) =>
  h.section
    .class('reveal-step reveal-step-2 w-full')
    .children(
      h.div
        .class(
          'space-y-3 text-[13px] leading-[1.7] text-ink dark:text-neutral-200',
        )
        .children(
          h.p(
            'Frontend engineer from Indonesia. I build interfaces and developer tools, with equal interest in how software feels and how it works.',
          ),
          h.p.children(
            'This is where I share what I’m building, learning, and ',
            ThinkingAbout(h),
            ' through projects, experiments, and notes on software.',
          ),
          h.p.children(
            'Find me on ',
            GitHubCard(h, status),
            h.span.class('mx-1 text-coral').children('↗'),
            ' or email ',
            h.a
              .attr('href', `mailto:${emailAddress}`)
              .class(
                'inline-flex items-center gap-1 underline decoration-dotted decoration-neutral-400 underline-offset-4 hover:text-coral',
              )
              .children(MailIcon(h), emailAddress),
            '.',
          ),
        ),
    )

const PostRow = (h: H, post: PostSummary) =>
  InternalLink(h, postRoute(post.section, post.slug), route =>
    HomePageMessage.ClickedInternalLink({ route }),
  )
    .key(post.slug)
    .class(
      'post-row group flex w-full items-center gap-3 py-2 text-[12px] leading-[1.7] no-underline',
    )
    .children(
      h.span
        .class(
          'min-w-0 font-instrument text-[16px] leading-[1.3] text-ink transition-colors group-hover:text-coral dark:text-neutral-200 dark:group-hover:text-coral-bright',
        )
        .children(post.title),
      h.span.class(
        'min-h-px min-w-6 flex-1 border-b border-neutral-300 dark:border-neutral-600',
      ),
      h.span
        .class(
          'shrink-0 whitespace-nowrap text-right text-neutral-600 dark:text-neutral-400 max-sm:hidden',
        )
        .children(post.dateLabel),
    )

const LatestPosts = (h: H) =>
  h.section
    .class('reveal-step reveal-step-3 space-y-6')
    .children(
      h.p.class('text-[12px] text-neutral-500').children('Latest posts'),
      Array.isReadonlyArrayNonEmpty(publishedPosts)
        ? h.div
            .class('flex w-full flex-col')
            .children(publishedPosts.map(post => PostRow(h, post)))
        : h.p.class('text-[12px] text-neutral-500').children('No posts yet.'),
    )

export const HomeView = (h: H, status: GitHubStatus) =>
  h.div.class('space-y-12').children(Introduction(h, status), LatestPosts(h))
