import { Option } from 'effect'
import {
  Command,
  Mount,
  Subscription,
  blur,
  click,
  expect,
  focus,
  given,
  hover,
  keydown,
  role,
  scene,
  selector,
  text,
} from 'foldkit/scene'
import { fromString as parseUrl } from 'foldkit/url'
import { beforeAll, describe, test } from 'vitest'

import { findLoadedPost, loadPost } from './content'
import {
  CopyLink,
  ScrollToReadingProgress,
  SyncHead,
  WaitBeforeCopyReset,
  initialModel,
  update,
  view,
} from './main'
import { Message } from './message'
import { Navigation } from './navigation'
import { PostReveal } from './post'
import { AppRoute } from './route'
import { RandomScribble } from './view/home'
import { DitherImages } from './view/post'
import { HollowMark, SeaFooter } from './view/shell'

const homeModel = initialModel(AppRoute.Home())

const lastSliceOf = (slug: string): number =>
  Option.getOrThrow(findLoadedPost(slug)).slices.length - 1

const sliceAt = (index: number) => selector(`[data-post-slice="${index}"]`)

const postModel = (
  section: 'thought' | 'lab',
  slug: string,
  failedPostSlug = Option.none<string>(),
) => ({
  ...initialModel(AppRoute.Post({ section, slug })),
  failedPostSlug,
})

describe('home page', () => {
  test('lists published posts and leaves out drafts', () => {
    scene(
      { update, view },
      given(homeModel),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(RandomScribble, Message.CompletedRandomScribble()),
      expect(text('Reconstruct', { exact: false })).toExist(),
      expect(text('Chaotic pendulum', { exact: false })).toExist(),
      expect(
        text('Everyone Is Narcissistic Today', { exact: false }),
      ).toBeAbsent(),
    )
  })

  test('says so once GitHub activity could not be loaded', () => {
    scene(
      { update, view },
      given({ ...homeModel, gitHubFailed: true }),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(RandomScribble, Message.CompletedRandomScribble()),
      expect(text('GitHub activity is unavailable.')).toExist(),
    )
  })
})

describe('section page', () => {
  test('lists the published posts of thought and not those of lab', () => {
    scene(
      { update, view },
      given(initialModel(AppRoute.Section({ section: 'thought' }))),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      expect(role('heading', { name: 'thought', level: 1 })).toExist(),
      expect(text('Chaotic pendulum', { exact: false })).toExist(),
      expect(text('Reconstruct', { exact: false })).toBeAbsent(),
      expect(
        text('Everyone Is Narcissistic Today', { exact: false }),
      ).toBeAbsent(),
    )
  })

  test('lists the lab posts under lab', () => {
    scene(
      { update, view },
      given(initialModel(AppRoute.Section({ section: 'lab' }))),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      expect(role('heading', { name: 'lab', level: 1 })).toExist(),
      expect(text('Reconstruct', { exact: false })).toExist(),
      expect(text('Chaotic pendulum', { exact: false })).toBeAbsent(),
    )
  })

  test('marks the navigation link of its own section as the current page', () => {
    scene(
      { update, view },
      given(initialModel(AppRoute.Section({ section: 'lab' }))),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      expect(role('link', { name: 'lab' })).toHaveAttr('aria-current', 'page'),
      expect(role('link', { name: 'thought' })).toHaveAttr(
        'aria-current',
        'false',
      ),
    )
  })
})

describe('header', () => {
  test('offers the theme that the toggle switches to', () => {
    scene(
      { update, view },
      given(homeModel),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(RandomScribble, Message.CompletedRandomScribble()),
      expect(role('button', { name: 'Use dark theme' })).toExist(),
    )
  })

  test('offers the light theme once the dark theme is shown', () => {
    scene(
      { update, view },
      given({ ...homeModel, theme: 'dark' }),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(RandomScribble, Message.CompletedRandomScribble()),
      expect(role('button', { name: 'Use light theme' })).toExist(),
    )
  })
})

describe('post page', () => {
  beforeAll(async () => {
    await loadPost('chaotic-pendulum')
  })

  test('renders the title and the navigation between posts', () => {
    scene(
      { update, view },
      given(postModel('thought', 'chaotic-pendulum')),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.expectHas(DitherImages),
      Mount.resolve(DitherImages, Message.CompletedDitherImages()),
      expect(role('heading', { name: 'Chaotic pendulum', level: 1 })).toExist(),
      expect(role('navigation', { name: 'Post navigation' })).toExist(),
    )
  })

  test('reveals the rail with the action bar and the post navigation, after the title', () => {
    scene(
      { update, view },
      given(postModel('thought', 'chaotic-pendulum')),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(DitherImages, Message.CompletedDitherImages()),
      expect(selector('aside')).toHaveClass('reveal-step'),
      expect(selector('aside')).toHaveClass('reveal-step-4'),
      expect(selector('.post-action-bar')).toHaveClass('reveal-step-4'),
      expect(role('navigation', { name: 'Post navigation' })).toHaveClass(
        'reveal-step-4',
      ),
      expect(selector('.post-prose')).toHaveClass('reveal-prose'),
    )
  })

  test('a post reached by navigation shows the opening slice, then one more per tick', () => {
    const tick = Subscription.emit(Message.ElapsedPostSliceInterval())
    scene(
      { update, view },
      given({
        ...postModel('thought', 'chaotic-pendulum'),
        postReveal: PostReveal.Revealing({ shown: 1 }),
        pageGeneration: 1,
      }),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(DitherImages, Message.CompletedDitherImages()),
      expect(sliceAt(0)).toExist(),
      expect(sliceAt(1)).toBeAbsent(),
      tick,
      expect(sliceAt(0)).toExist(),
      expect(sliceAt(1)).toExist(),
      expect(sliceAt(2)).toBeAbsent(),
      tick,
      expect(sliceAt(2)).toExist(),
      expect(sliceAt(3)).toBeAbsent(),
    )
  })

  test('a post loaded directly shows every slice', () => {
    scene(
      { update, view },
      given(postModel('thought', 'chaotic-pendulum')),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(DitherImages, Message.CompletedDitherImages()),
      expect(sliceAt(0)).toExist(),
      expect(sliceAt(lastSliceOf('chaotic-pendulum'))).toExist(),
    )
  })

  test('shows a loading state for a post whose body has not arrived yet', () => {
    scene(
      { update, view },
      given(postModel('lab', 'reconstruct')),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      expect(text('Loading post…')).toExist(),
    )
  })

  test('shows a failure state once loading the body has failed', () => {
    scene(
      { update, view },
      given(postModel('lab', 'reconstruct', Option.some('reconstruct'))),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      expect(text('This post could not be loaded.')).toExist(),
    )
  })

  test('shows the not-found view for a post that is not published in that section', () => {
    scene(
      { update, view },
      given(postModel('lab', 'chaotic-pendulum')),
      expect(text('Not found')).toExist(),
      expect(text('/lab/chaotic-pendulum/')).toExist(),
    )
  })

  test('shows the not-found view for a draft, which has no address of its own', () => {
    scene(
      { update, view },
      given(postModel('thought', 'everyone-is-narcissistic-today')),
      expect(text('Not found')).toExist(),
      expect(text('/thought/everyone-is-narcissistic-today/')).toExist(),
    )
  })
})

describe('unknown paths', () => {
  test('show the not-found view with the path and a way back', () => {
    scene(
      { update, view },
      given(initialModel(AppRoute.NotFound({ path: '/about' }))),
      expect(text('Not found')).toExist(),
      expect(text('/about')).toExist(),
      expect(role('link', { name: 'Back to the start' })).toHaveAttr(
        'href',
        '/',
      ),
    )
  })
})

describe('reading furniture of a post', () => {
  beforeAll(async () => {
    await loadPost('chaotic-pendulum')
  })

  test('the rail reports how far the reader has got', () => {
    scene(
      { update, view },
      given(postModel('thought', 'chaotic-pendulum')),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.expectHas(DitherImages),
      Mount.resolve(DitherImages, Message.CompletedDitherImages()),
      expect(role('slider', { name: 'Reading progress' })).toHaveAttr(
        'aria-valuetext',
        '0% read',
      ),
      Subscription.emit(
        Message.UpdatedReadingProgress({
          progress: { percent: 35, headings: [] },
        }),
      ),
      expect(role('slider', { name: 'Reading progress' })).toHaveAttr(
        'aria-valuetext',
        '35% read',
      ),
    )
  })

  test('the keyboard on the rail and a tick both move the post', () => {
    scene(
      { update, view },
      given(postModel('thought', 'chaotic-pendulum')),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.expectHas(DitherImages),
      Mount.resolve(DitherImages, Message.CompletedDitherImages()),
      keydown(role('slider', { name: 'Reading progress' }), 'PageDown'),
      Command.expectExact(ScrollToReadingProgress({ percent: 10 })),
      Command.resolve(
        ScrollToReadingProgress({ percent: 10 }),
        Message.CompletedScrollToReadingProgress(),
      ),
      click('[data-reading-progress-tick="40"]'),
      Command.expectExact(ScrollToReadingProgress({ percent: 40 })),
      Command.resolve(
        ScrollToReadingProgress({ percent: 40 }),
        Message.CompletedScrollToReadingProgress(),
      ),
    )
  })

  test('the action bar links back to the section and copies the address', () => {
    const copy = CopyLink({
      url: 'https://faah.me/thought/chaotic-pendulum/',
      revision: 1,
    })

    scene(
      { update, view },
      given(postModel('thought', 'chaotic-pendulum')),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.expectHas(DitherImages),
      Mount.resolve(DitherImages, Message.CompletedDitherImages()),
      expect(role('link', { name: 'Back to section' })).toHaveAttr(
        'href',
        '/thought/',
      ),
      click(role('button', { name: 'Copy link to clipboard' })),
      Command.expectExact(copy),
      Command.resolve(copy, Message.SucceededCopyLink({ revision: 1 })),
      expect(role('button', { name: 'Link copied' })).toExist(),
      Command.expectExact(WaitBeforeCopyReset({ revision: 1 })),
      Command.resolve(
        WaitBeforeCopyReset({ revision: 1 }),
        Message.CompletedWaitBeforeCopyReset({ revision: 1 }),
      ),
      expect(role('button', { name: 'Copy link to clipboard' })).toExist(),
    )
  })
})

describe('sea footer', () => {
  const seaFooter = selector('#sea-footer')
  const labLink = role('link', { name: 'lab' })

  test('stays mounted with the hollow mark across pages and both end on a page without the shell', () => {
    const notFound = AppRoute.NotFound({ path: '/about' })
    const thought = AppRoute.Section({ section: 'thought' })
    scene(
      { update, view },
      given(homeModel),
      Mount.expectHas(SeaFooter),
      Mount.expectHas(HollowMark),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(RandomScribble, Message.CompletedRandomScribble()),
      Subscription.emit(
        Message.ChangedUrl({
          url: Option.getOrThrow(parseUrl('https://faah.me/thought/')),
        }),
      ),
      Command.resolve(
        SyncHead({ route: thought }),
        Message.CompletedSyncHead(),
      ),
      Mount.expectEnded(RandomScribble),
      Mount.expectNone(),
      Subscription.emit(
        Message.ChangedUrl({
          url: Option.getOrThrow(parseUrl('https://faah.me/about')),
        }),
      ),
      Command.resolve(
        SyncHead({ route: notFound }),
        Message.CompletedSyncHead(),
      ),
      Mount.expectEnded(SeaFooter),
      Mount.expectEnded(HollowMark),
      expect(text('Not found')).toExist(),
      expect(seaFooter).toBeAbsent(),
      expect(selector('canvas.hollow-mark')).toBeAbsent(),
    )
  })

  test('engages while the lab link is hovered or focused', () => {
    scene(
      { update, view },
      given(homeModel),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(RandomScribble, Message.CompletedRandomScribble()),
      expect(seaFooter).toHaveAttr('data-lab-interaction', 'idle'),
      hover(labLink),
      expect(seaFooter).toHaveAttr('data-lab-interaction', 'hovered'),
      blur(labLink),
      expect(seaFooter).toHaveAttr('data-lab-interaction', 'idle'),
      focus(labLink),
      expect(seaFooter).toHaveAttr('data-lab-interaction', 'hovered'),
    )
  })

  test('stays engaged on the lab section without the link', () => {
    scene(
      { update, view },
      given(initialModel(AppRoute.Section({ section: 'lab' }))),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      expect(seaFooter).toHaveAttr('data-lab-interaction', 'hovered'),
      blur(labLink),
      expect(seaFooter).toHaveAttr('data-lab-interaction', 'hovered'),
    )
  })

  test('an engaged lab link no longer counts once the page changes', () => {
    const thought = AppRoute.Section({ section: 'thought' })
    scene(
      { update, view },
      given(homeModel),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(RandomScribble, Message.CompletedRandomScribble()),
      focus(labLink),
      Subscription.emit(
        Message.ChangedUrl({
          url: Option.getOrThrow(parseUrl('https://faah.me/thought/')),
        }),
      ),
      Command.resolve(
        SyncHead({ route: thought }),
        Message.CompletedSyncHead(),
      ),
      Mount.expectEnded(RandomScribble),
      expect(seaFooter).toHaveAttr('data-lab-interaction', 'idle'),
    )
  })
})

describe('hollow mark', () => {
  const hollowMark = selector('canvas.hollow-mark')
  const labLink = role('link', { name: 'lab' })

  test('turns grey with the lab link and on the lab section', () => {
    scene(
      { update, view },
      given(homeModel),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(RandomScribble, Message.CompletedRandomScribble()),
      expect(hollowMark).toHaveAttr('data-hollow', 'starting'),
      expect(hollowMark).toHaveAttr('data-lab-interaction', 'idle'),
      hover(labLink),
      expect(hollowMark).toHaveAttr('data-lab-interaction', 'hovered'),
      blur(labLink),
      expect(hollowMark).toHaveAttr('data-lab-interaction', 'idle'),
    )
  })
})

describe('route motion', () => {
  const pageView = selector('#page-view')
  const thoughtUrl = Option.getOrThrow(parseUrl('https://faah.me/thought/'))

  test('the page is at rest when nothing is being followed', () => {
    scene(
      { update, view },
      given(homeModel),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(RandomScribble, Message.CompletedRandomScribble()),
      expect(pageView).toHaveAttr('data-route-motion', 'idle'),
    )
  })

  test('a page being left fades, and the page that replaces it arrives at rest', () => {
    scene(
      { update, view },
      given({
        ...homeModel,
        navigation: Navigation.Leaving({ url: thoughtUrl, revision: 1 }),
        navigationRevision: 1,
      }),
      Mount.resolve(SeaFooter, Message.CompletedSeaFooter()),
      Mount.resolve(HollowMark, Message.CompletedHollowMark()),
      Mount.resolve(RandomScribble, Message.CompletedRandomScribble()),
      expect(pageView).toHaveAttr('data-route-motion', 'leaving'),
      Subscription.emit(Message.ChangedUrl({ url: thoughtUrl })),
      Command.resolve(
        SyncHead({ route: AppRoute.Section({ section: 'thought' }) }),
        Message.CompletedSyncHead(),
      ),
      Mount.expectEnded(RandomScribble),
      expect(pageView).toHaveAttr('data-route-motion', 'idle'),
      expect(role('heading', { name: 'thought', level: 1 })).toExist(),
    )
  })
})
