import { Effect, Option } from 'effect'
import { Server } from 'foldkit/experimental'
import { fromString as parseUrl } from 'foldkit/url'
import { beforeAll, describe, expect, test } from 'vitest'

import { findLoadedPost } from './content'
import { init, preloadRoute, view } from './main'
import { urlToAppRoute } from './route'

const renderedPage = (path: string) =>
  Server.renderToString(
    { routing: {}, init, view },
    { url: `https://faah.me${path}`, isHydratable: false },
  )

describe('rendered post page', () => {
  beforeAll(async () => {
    const url = Option.getOrThrow(
      parseUrl('https://faah.me/thought/chaotic-pendulum/'),
    )
    await preloadRoute(urlToAppRoute(url))
  })

  test('puts the post body into the server markup with heading ids', async () => {
    const page = await Effect.runPromise(
      renderedPage('/thought/chaotic-pendulum/'),
    )

    expect(page.html).toContain('There is a particular kind of exhaustion')
    expect(page.html).toContain(
      '<h2 id="the-walk-back-down-the-mountain" tabindex="-1">',
    )
    expect(page.title).toBe('Chaotic pendulum')
    expect(page.canonical).toBe('https://faah.me/thought/chaotic-pendulum/')
  })

  test('renders every slice of a post that was loaded directly', async () => {
    const post = Option.getOrThrow(findLoadedPost('chaotic-pendulum'))
    const page = await Effect.runPromise(
      renderedPage('/thought/chaotic-pendulum/'),
    )

    expect(post.slices.length).toBeGreaterThan(1)
    post.slices.forEach((_, index) => {
      expect(page.html).toContain(`data-post-slice="${index}"`)
    })
    expect(page.html).not.toContain(`data-post-slice="${post.slices.length}"`)
  })
})
