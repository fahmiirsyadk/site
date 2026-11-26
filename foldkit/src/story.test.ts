import { Option } from 'effect'
import { UrlRequest } from 'foldkit/navigation'
import { Command, given, message, model, story } from 'foldkit/story'
import { fromString as parseUrl } from 'foldkit/url'
import { beforeAll, describe, expect, test } from 'vitest'

import { loadPost } from './content'
import {
  ApplyTheme,
  CopyLink,
  LoadGitHubContributions,
  LoadGitHubProfile,
  LoadPost,
  NavigateInternal,
  ScrollTarget,
  ScrollToReadingProgress,
  ScrollToTarget,
  SyncHead,
  WaitBeforeCopyReset,
  WaitBeforeNavigation,
  documentOf,
  init,
  initialModel,
  update,
} from './main'
import { Message } from './message'
import { CopyStatus } from './post'
import { ProgressCommand, emptyReadingProgress } from './reading'
import { AppRoute } from './route'

const urlFor = (path: string) =>
  Option.getOrThrow(parseUrl(`https://faah.me${path}`))

const homeModel = initialModel(AppRoute.Home())

const chaoticRoute = AppRoute.Post({
  section: 'thought',
  slug: 'chaotic-pendulum',
})

const chaoticModel = (pendingScroll = Option.none<ScrollTarget>()) => ({
  ...initialModel(chaoticRoute),
  pendingScroll,
})

const resolvedHead = (route: AppRoute) =>
  Command.resolve(SyncHead({ route }), Message.CompletedSyncHead())

const resolvedScroll = (target: ScrollTarget) =>
  Command.resolve(ScrollToTarget({ target }), Message.CompletedScrollToTarget())

describe('navigating to a post', () => {
  test('requests the post body when it has not been loaded yet', () => {
    story(
      update,
      given(homeModel),
      message(Message.ChangedUrl({ url: urlFor('/lab/reconstruct/') })),
      Command.expectHas(LoadPost({ slug: 'reconstruct' })),
      Command.resolve(
        LoadPost({ slug: 'reconstruct' }),
        Message.SucceededLoadPost({ slug: 'reconstruct' }),
      ),
      resolvedHead(AppRoute.Post({ section: 'lab', slug: 'reconstruct' })),
    )
  })

  test('requests nothing for a path that is not a published post', () => {
    const route = AppRoute.Post({
      section: 'lab',
      slug: 'everyone-is-narcissistic-today',
    })

    story(
      update,
      given(homeModel),
      message(
        Message.ChangedUrl({
          url: urlFor('/lab/everyone-is-narcissistic-today/'),
        }),
      ),
      Command.expectExact(SyncHead({ route })),
      resolvedHead(route),
    )
  })

  test('records a failed load so the page can say so', () => {
    story(
      update,
      given(homeModel),
      message(Message.FailedLoadPost({ slug: 'reconstruct' })),
      Command.expectNone(),
    )
  })
})

describe('following a link', () => {
  beforeAll(async () => {
    await loadPost('chaotic-pendulum')
  })

  test('sends the browser to the link target before the page changes', () => {
    const url = urlFor('/thought/chaotic-pendulum/')

    story(
      update,
      given(homeModel),
      message(Message.ClickedLink({ request: UrlRequest.Internal({ url }) })),
      Command.expectExact(WaitBeforeNavigation({ url, revision: 1 })),
      Command.resolve(
        WaitBeforeNavigation({ url, revision: 1 }),
        Message.CompletedWaitBeforeNavigation({ url, revision: 1 }),
      ),
      Command.expectExact(NavigateInternal({ url })),
      Command.resolve(
        NavigateInternal({ url }),
        Message.CompletedNavigateInternal({ url }),
      ),
      Command.expectExact(
        SyncHead({ route: chaoticRoute }),
        ScrollToTarget({ target: ScrollTarget.Top() }),
      ),
      resolvedHead(chaoticRoute),
      resolvedScroll(ScrollTarget.Top()),
    )
  })

  test('starts a newly loaded page at the top', () => {
    const url = urlFor('/thought/chaotic-pendulum/')

    story(
      update,
      given(homeModel),
      message(Message.CompletedNavigateInternal({ url })),
      Command.expectExact(
        SyncHead({ route: chaoticRoute }),
        ScrollToTarget({ target: ScrollTarget.Top() }),
      ),
      resolvedHead(chaoticRoute),
      resolvedScroll(ScrollTarget.Top()),
      model(current => {
        expect(current.pendingScroll).toEqual(Option.none())
      }),
    )
  })

  test('brings a fragment into view on the page it links to', () => {
    const url = urlFor('/thought/chaotic-pendulum/#fn1')
    const target = ScrollTarget.Fragment({ id: 'fn1' })

    story(
      update,
      given(chaoticModel()),
      message(Message.CompletedNavigateInternal({ url })),
      Command.expectExact(
        SyncHead({ route: chaoticRoute }),
        ScrollToTarget({ target }),
      ),
      resolvedHead(chaoticRoute),
      resolvedScroll(target),
    )
  })

  test('reads a percent-encoded fragment that is malformed as its raw text', () => {
    const url = urlFor('/thought/chaotic-pendulum/#%E0%A4%A')
    const target = ScrollTarget.Fragment({ id: '%E0%A4%A' })

    story(
      update,
      given(chaoticModel()),
      message(Message.CompletedNavigateInternal({ url })),
      Command.expectExact(
        SyncHead({ route: chaoticRoute }),
        ScrollToTarget({ target }),
      ),
      resolvedHead(chaoticRoute),
      resolvedScroll(target),
    )
  })

  test('holds a fragment until a post that is still loading arrives', () => {
    const url = urlFor('/thought/reverse-engineering-grok-build-cli/#fn1')
    const route = AppRoute.Post({
      section: 'thought',
      slug: 'reverse-engineering-grok-build-cli',
    })

    story(
      update,
      given(homeModel),
      message(Message.CompletedNavigateInternal({ url })),
      Command.expectExact(
        SyncHead({ route }),
        LoadPost({ slug: 'reverse-engineering-grok-build-cli' }),
      ),
      resolvedHead(route),
      Command.resolve(
        LoadPost({ slug: 'reverse-engineering-grok-build-cli' }),
        Message.FailedLoadPost({
          slug: 'reverse-engineering-grok-build-cli',
        }),
      ),
      model(current => {
        expect(current.pendingScroll).toEqual(
          Option.some(ScrollTarget.Fragment({ id: 'fn1' })),
        )
      }),
    )
  })

  test('brings a held fragment into view once its post has loaded', () => {
    const target = ScrollTarget.Fragment({ id: 'fn1' })

    story(
      update,
      given(chaoticModel(Option.some(target))),
      message(Message.SucceededLoadPost({ slug: 'chaotic-pendulum' })),
      Command.expectExact(ScrollToTarget({ target })),
      resolvedScroll(target),
    )
  })
})

describe('back and forward', () => {
  test('leaves scrolling to the browser and drops a held fragment', () => {
    story(
      update,
      given(chaoticModel(Option.some(ScrollTarget.Fragment({ id: 'fn1' })))),
      message(Message.ChangedUrl({ url: urlFor('/') })),
      Command.expectExact(SyncHead({ route: AppRoute.Home() })),
      resolvedHead(AppRoute.Home()),
      model(current => {
        expect(current.pendingScroll).toEqual(Option.none())
      }),
    )
  })
})

describe('document after navigating', () => {
  test.each([
    ['/', '/', 'Faah'],
    ['/thought/', '/thought/', 'thought - Faah'],
    [
      '/thought/chaotic-pendulum/',
      '/thought/chaotic-pendulum/',
      'Chaotic pendulum',
    ],
    [
      '/thought/everyone-is-narcissistic-today/',
      '/thought/everyone-is-narcissistic-today/',
      'Not found - Faah',
    ],
    ['/about/', '/about', 'Not found - Faah'],
  ])(
    'from a post, %s names its own title, canonical and og:url',
    (path, canonicalPath, title) => {
      const { model: next } = update(
        chaoticModel(),
        Message.ChangedUrl({ url: urlFor(path) }),
      )
      const document = documentOf(next)

      expect(document.title).toBe(title)
      expect(document.canonical).toBe(`https://faah.me${canonicalPath}`)
      expect(document.ogUrl).toBe(`https://faah.me${canonicalPath}`)
    },
  )
})

describe('theme', () => {
  test('switches the theme and stores the one it switched to', () => {
    story(
      update,
      given(homeModel),
      message(Message.ToggledTheme()),
      Command.expectHas(ApplyTheme({ theme: 'dark' })),
      Command.resolve(
        ApplyTheme({ theme: 'dark' }),
        Message.CompletedApplyTheme(),
      ),
      model(current => {
        expect(current.theme).toBe('dark')
      }),
    )
  })

  test('adopts the theme the reader chose before the page was shown', () => {
    story(
      update,
      given(homeModel),
      message(Message.CompletedBootTheme({ theme: 'dark' })),
      model(current => {
        expect(current.theme).toBe('dark')
      }),
    )
  })
})

describe('GitHub card data', () => {
  test('waits for the reader to reach the card before fetching it', () => {
    const { commands = [] } = init(urlFor('/'))
    const names = commands.map(command => command.name)
    expect(names).not.toContain(LoadGitHubProfile.name)
    expect(names).not.toContain(LoadGitHubContributions.name)
  })

  test('fetches the card data the first time the reader reaches the card', () => {
    story(
      update,
      given(homeModel),
      message(Message.EngagedGitHubPreview()),
      Command.expectExact(LoadGitHubProfile(), LoadGitHubContributions()),
      Command.resolve(
        LoadGitHubProfile(),
        Message.SucceededLoadGitHubProfile({ profile: { followers: 7 } }),
      ),
      Command.resolve(
        LoadGitHubContributions(),
        Message.SucceededLoadGitHubContributions({
          contributions: { total: { lastYear: 3 }, contributions: [] },
        }),
      ),
      message(Message.EngagedGitHubPreview()),
      Command.expectNone(),
      model(current => {
        expect(current.gitHubProfile).toEqual(Option.some({ followers: 7 }))
      }),
    )
  })

  test('keeps the profile once it has loaded', () => {
    story(
      update,
      given(homeModel),
      message(
        Message.SucceededLoadGitHubProfile({ profile: { followers: 7 } }),
      ),
      model(current => {
        expect(current.gitHubProfile).toEqual(Option.some({ followers: 7 }))
      }),
    )
  })

  test('records a failed load so the card can say so', () => {
    story(
      update,
      given(homeModel),
      message(Message.FailedLoadGitHubContributions()),
      model(current => {
        expect(current.gitHubFailed).toBe(true)
      }),
    )
  })
})

const readingModel = (percent: number) => ({
  ...chaoticModel(),
  reading: { percent, headings: [] },
})

const copyUrl = 'https://faah.me/thought/chaotic-pendulum/'

describe('reading progress', () => {
  test('moves the post from where the reader is, clamped to its ends', () => {
    story(
      update,
      given(readingModel(95)),
      message(
        Message.PressedReadingProgressKey({
          command: ProgressCommand.AdjustBy({ delta: 10 }),
        }),
      ),
      Command.expectExact(ScrollToReadingProgress({ percent: 100 })),
      Command.resolve(
        ScrollToReadingProgress({ percent: 100 }),
        Message.CompletedScrollToReadingProgress(),
      ),
      message(
        Message.UpdatedReadingProgress({
          progress: { percent: 3, headings: [] },
        }),
      ),
      message(
        Message.PressedReadingProgressKey({
          command: ProgressCommand.AdjustBy({ delta: -5 }),
        }),
      ),
      Command.expectExact(ScrollToReadingProgress({ percent: 0 })),
      Command.resolve(
        ScrollToReadingProgress({ percent: 0 }),
        Message.CompletedScrollToReadingProgress(),
      ),
    )
  })

  test('a tick or Home key scrolls to its own position regardless of the current one', () => {
    story(
      update,
      given(readingModel(20)),
      message(Message.ClickedReadingTick({ percent: 40 })),
      Command.expectExact(ScrollToReadingProgress({ percent: 40 })),
      Command.resolve(
        ScrollToReadingProgress({ percent: 40 }),
        Message.CompletedScrollToReadingProgress(),
      ),
      message(
        Message.PressedReadingProgressKey({
          command: ProgressCommand.SelectAt({ percent: 0 }),
        }),
      ),
      Command.expectExact(ScrollToReadingProgress({ percent: 0 })),
      Command.resolve(
        ScrollToReadingProgress({ percent: 0 }),
        Message.CompletedScrollToReadingProgress(),
      ),
    )
  })

  test('leaving the post clears its reading state and copy confirmation', () => {
    const copied = {
      ...readingModel(60),
      copy: { status: CopyStatus.Copied(), revision: 1 },
    }

    story(
      update,
      given(copied),
      message(Message.ChangedUrl({ url: urlFor('/') })),
      resolvedHead(AppRoute.Home()),
      model(current => {
        expect(current.reading).toEqual(emptyReadingProgress)
        expect(current.copy.status).toEqual(CopyStatus.NotCopied())
      }),
    )
  })
})

describe('copying the link', () => {
  test('copies the canonical address and confirms it until the reset comes due', () => {
    story(
      update,
      given(chaoticModel()),
      message(Message.ClickedCopyLink()),
      Command.expectExact(CopyLink({ url: copyUrl, revision: 1 })),
      Command.resolve(
        CopyLink({ url: copyUrl, revision: 1 }),
        Message.SucceededCopyLink({ revision: 1 }),
      ),
      Command.expectExact(WaitBeforeCopyReset({ revision: 1 })),
      Command.resolve(
        WaitBeforeCopyReset({ revision: 1 }),
        Message.CompletedWaitBeforeCopyReset({ revision: 1 }),
      ),
      model(current => {
        expect(current.copy.status).toEqual(CopyStatus.NotCopied())
      }),
    )
  })

  test('a failed copy leaves the link uncopied and schedules no reset', () => {
    story(
      update,
      given(chaoticModel()),
      message(Message.ClickedCopyLink()),
      Command.resolve(
        CopyLink({ url: copyUrl, revision: 1 }),
        Message.FailedCopyLink({ revision: 1 }),
      ),
      Command.expectNone(),
      model(current => {
        expect(current.copy.status).toEqual(CopyStatus.NotCopied())
      }),
    )
  })

  test('a result or reset from an earlier copy or visit is ignored', () => {
    const confirmed = {
      ...chaoticModel(),
      copy: { status: CopyStatus.Copied(), revision: 2 },
    }

    story(
      update,
      given(confirmed),
      message(Message.CompletedWaitBeforeCopyReset({ revision: 1 })),
      Command.expectNone(),
      message(Message.SucceededCopyLink({ revision: 1 })),
      Command.expectNone(),
      model(current => {
        expect(current.copy.status).toEqual(CopyStatus.Copied())
      }),
    )
  })
})
