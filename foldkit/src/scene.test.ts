import { Option } from 'effect'
import { Mount, expect, given, role, scene, text } from 'foldkit/scene'
import { beforeAll, describe, test } from 'vitest'

import { loadPost } from './content'
import { DitherImages, Message, Model, update, view } from './main'
import { AppRoute } from './route'

const homeModel = Model.make({
  route: AppRoute.Home(),
  failedPostSlug: Option.none(),
  pendingScroll: Option.none(),
})

const postModel = (
  section: 'thought' | 'lab',
  slug: string,
  failedPostSlug = Option.none<string>(),
) =>
  Model.make({
    route: AppRoute.Post({ section, slug }),
    failedPostSlug,
    pendingScroll: Option.none(),
  })

describe('home page', () => {
  test('lists published posts and leaves out drafts', () => {
    scene(
      { update, view },
      given(homeModel),
      expect(text('Reconstruct', { exact: false })).toExist(),
      expect(text('Chaotic pendulum', { exact: false })).toExist(),
      expect(
        text('Everyone Is Narcissistic Today', { exact: false }),
      ).toBeAbsent(),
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
      Mount.expectHas(DitherImages),
      Mount.resolve(DitherImages, Message.CompletedDitherImages()),
      expect(role('heading', { name: 'Chaotic pendulum', level: 1 })).toExist(),
      expect(role('navigation', { name: 'Post navigation' })).toExist(),
    )
  })

  test('shows a loading state for a post whose body has not arrived yet', () => {
    scene(
      { update, view },
      given(postModel('lab', 'reconstruct')),
      expect(text('Loading post…')).toExist(),
    )
  })

  test('shows a failure state once loading the body has failed', () => {
    scene(
      { update, view },
      given(postModel('lab', 'reconstruct', Option.some('reconstruct'))),
      expect(text('This post could not be loaded.')).toExist(),
    )
  })

  test('shows the not-found view for a post that is not published in that section', () => {
    scene(
      { update, view },
      given(postModel('lab', 'chaotic-pendulum')),
      expect(text('Not found')).toExist(),
      expect(text('No page exists at /lab/chaotic-pendulum/.')).toExist(),
    )
  })
})

describe('unknown paths', () => {
  test('show the not-found view with the path', () => {
    scene(
      { update, view },
      given(
        Model.make({
          route: AppRoute.NotFound({ path: '/about/' }),
          failedPostSlug: Option.none(),
          pendingScroll: Option.none(),
        }),
      ),
      expect(text('Not found')).toExist(),
      expect(text('No page exists at /about/.')).toExist(),
    )
  })
})
