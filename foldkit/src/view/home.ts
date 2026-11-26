import { Array, Effect } from 'effect'
import { Mount } from 'foldkit'
import { type Html, type HtmlBuilder } from 'foldkit/html'

import {
  emailAddress,
  githubAvatarUrl,
  githubDisplayName,
  githubLocation,
  githubProfileUrl,
  githubUsername,
} from '../config'
import { publishedPosts } from '../content'
import { GitHubStatus, statusOf } from '../github'
import { type Model } from '../main'
import { Message } from '../message'
import { type PostSummary } from '../post'
import { AppRoute } from '../route'
import {
  attachScribble,
  scribbleKey,
  scribblePathKey,
} from '../scribble/widget'
import { githubIcon, mailIcon } from './icons'
import { internalLinkAttributes } from './link'

export const RandomScribble = Mount.define('RandomScribble', {
  messages: [Message.CompletedRandomScribble],
  execute: ({ element }) =>
    attachScribble(element).pipe(Effect.as(Message.CompletedRandomScribble())),
})

const thinkingAbout = (h: HtmlBuilder<Message>): Html =>
  h.span(
    [
      h.DataAttribute(scribbleKey, 'true'),
      h.Class('thinking-scribble'),
      h.OnMount(RandomScribble()),
    ],
    [
      h.span([h.Class('thinking-scribble-text')], ['thinking about']),
      h.svg(
        [
          h.AriaHidden(true),
          h.ViewBox('0 0 132 72'),
          h.Class('thinking-scribble-svg'),
        ],
        [
          h.path([
            h.DataAttribute(scribblePathKey, 'true'),
            h.D(
              'M8 38Q12 8 43 12 76 16 57 45 38 70 20 48 0 24 47 6 92-4 111 25 128 52 83 51 35 49 61 13 84-12 105 36 118 72 68 61 17 50 31 17 41-8 79 17 112 38 75 66 35 82 14 43-2 13 49 20 103 27 88 55 73 78 42 47 12 17 55 5 98-5 119 31 129 60 82 42 37 24 47 59 55 79 91 53 122 32 97 14 71-4 28 31 5 54 52 67 100 76 109 38 116 6 66 25 22 43 41 8 62-10 89 30 108 58 65 55 26 52 21 31 17 9 60 16 104 22 93 48 80 70 48 40 22 15 71 7 116 1 119 39 120 68 72 48 29 31 8 38',
            ),
            h.Stroke('currentColor'),
            h.StrokeWidth('5.5'),
            h.StrokeLinecap('round'),
            h.StrokeLinejoin('round'),
            h.Class('thinking-scribble-path'),
          ]),
        ],
      ),
    ],
  )

const activityView = (status: GitHubStatus, h: HtmlBuilder<Message>): Html =>
  GitHubStatus.match<Html>(status, {
    Loading: () =>
      h.span([
        h.Class(
          'mt-3 block h-14 w-full animate-pulse rounded-sm bg-neutral-100 dark:bg-neutral-800',
        ),
      ]),
    Failed: () =>
      h.span(
        [h.Class('mt-3 block text-[10px] text-neutral-400')],
        ['GitHub activity is unavailable.'],
      ),
    Ready: ({ activity }) =>
      h.span(
        [],
        [
          h.span(
            [
              h.Class(
                'github-contribution-grid mt-3 grid w-full grid-flow-col grid-rows-4 gap-[2px]',
              ),
            ],
            activity.levels.map(level =>
              h.i([
                h.DataAttribute('level', String(level)),
                h.Class(
                  'github-contribution block aspect-square w-full rounded-[1px]',
                ),
              ]),
            ),
          ),
          h.span(
            [
              h.Class(
                'mt-2 flex items-center gap-1.5 text-[10px] text-neutral-400',
              ),
            ],
            [
              h.span(
                [],
                [
                  h.strong(
                    [
                      h.Class(
                        'font-semibold text-neutral-600 dark:text-neutral-300',
                      ),
                    ],
                    [String(activity.contributions)],
                  ),
                  ' contributions',
                ],
              ),
              h.span([h.AriaHidden(true)], ['·']),
              h.span(
                [],
                [
                  h.strong(
                    [
                      h.Class(
                        'font-semibold text-neutral-600 dark:text-neutral-300',
                      ),
                    ],
                    [String(activity.followers)],
                  ),
                  ' followers',
                ],
              ),
            ],
          ),
        ],
      ),
  })

const gitHubCard = (status: GitHubStatus, h: HtmlBuilder<Message>): Html =>
  h.span(
    [
      h.Class('github-preview group/github relative inline-block'),
      h.OnMouseEnter(Message.EngagedGitHubPreview()),
    ],
    [
      h.a(
        [
          h.Href(githubProfileUrl),
          h.OnFocus(Message.EngagedGitHubPreview()),
          h.Target('_blank'),
          h.Rel('noreferrer'),
          h.Class(
            'underline decoration-dotted decoration-neutral-400 underline-offset-4 hover:text-coral',
          ),
        ],
        [githubIcon, h.span([h.Class('ml-1')], ['GitHub'])],
      ),
      h.span(
        [
          h.Class(
            'github-preview-card pointer-events-none absolute bottom-[calc(100%+0.6rem)] left-1/2 z-30 w-52 rounded-md border border-neutral-200 bg-white p-3 text-left opacity-0 shadow-lg transition duration-200 group-hover/github:pointer-events-auto group-hover/github:opacity-100 group-focus-within/github:pointer-events-auto group-focus-within/github:opacity-100 dark:border-neutral-700 dark:bg-neutral-900',
          ),
        ],
        [
          h.span(
            [h.Class('flex items-center gap-2.5')],
            [
              h.img([
                h.Src(githubAvatarUrl),
                h.Alt(''),
                h.Class('h-8 w-8 rounded-full'),
              ]),
              h.span(
                [h.Class('flex min-w-0 flex-col leading-tight')],
                [
                  h.strong(
                    [h.Class('text-[12px] text-ink dark:text-neutral-100')],
                    [githubDisplayName],
                  ),
                  h.span(
                    [h.Class('text-[10px] text-neutral-400')],
                    [`@${githubUsername} · ${githubLocation}`],
                  ),
                ],
              ),
            ],
          ),
          activityView(status, h),
        ],
      ),
    ],
  )

const introduction = (status: GitHubStatus, h: HtmlBuilder<Message>): Html =>
  h.section(
    [h.Class('reveal-step reveal-step-2 w-full')],
    [
      h.div(
        [
          h.Class(
            'space-y-3 text-[13px] leading-[1.7] text-ink dark:text-neutral-200',
          ),
        ],
        [
          h.p(
            [],
            [
              'Frontend engineer from Indonesia. I build interfaces and developer tools, with equal interest in how software feels and how it works.',
            ],
          ),
          h.p(
            [],
            [
              'This is where I share what I’m building, learning, and ',
              thinkingAbout(h),
              ' through projects, experiments, and notes on software.',
            ],
          ),
          h.p(
            [],
            [
              'Find me on ',
              gitHubCard(status, h),
              h.span([h.Class('mx-1 text-coral')], ['↗']),
              ' or email ',
              h.a(
                [
                  h.Href(`mailto:${emailAddress}`),
                  h.Class(
                    'inline-flex items-center gap-1 underline decoration-dotted decoration-neutral-400 underline-offset-4 hover:text-coral',
                  ),
                ],
                [mailIcon, emailAddress],
              ),
              '.',
            ],
          ),
        ],
      ),
    ],
  )

const postRow = (post: PostSummary, h: HtmlBuilder<Message>): Html =>
  h.keyed('a')(
    post.slug,
    internalLinkAttributes(
      AppRoute.Post({ section: post.section, slug: post.slug }),
      [
        h.Class(
          'post-row group flex w-full items-center gap-3 py-2 text-[12px] leading-[1.7] no-underline',
        ),
      ],
      h,
    ),
    [
      h.span(
        [
          h.Class(
            'min-w-0 font-instrument text-[16px] leading-[1.3] text-ink transition-colors group-hover:text-coral dark:text-neutral-200 dark:group-hover:text-coral-bright',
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
        [
          h.Class(
            'shrink-0 whitespace-nowrap text-right text-neutral-600 dark:text-neutral-400 max-sm:hidden',
          ),
        ],
        [post.dateLabel],
      ),
    ],
  )

const latestPosts = (h: HtmlBuilder<Message>): Html =>
  h.section(
    [h.Class('reveal-step reveal-step-3 space-y-6')],
    [
      h.p([h.Class('text-[12px] text-neutral-500')], ['Latest posts']),
      Array.match(publishedPosts, {
        onEmpty: () =>
          h.p([h.Class('text-[12px] text-neutral-500')], ['No posts yet.']),
        onNonEmpty: () =>
          h.div(
            [h.Class('flex w-full flex-col')],
            publishedPosts.map(post => postRow(post, h)),
          ),
      }),
    ],
  )

export const homeView = (model: Model, h: HtmlBuilder<Message>): Html =>
  h.div(
    [h.Class('space-y-12')],
    [
      introduction(
        statusOf(
          model.gitHubProfile,
          model.gitHubContributions,
          model.gitHubFailed,
        ),
        h,
      ),
      latestPosts(h),
    ],
  )
