import { Effect, Option } from 'effect'
import { Server } from 'foldkit/experimental'
import { fromString as parseUrl } from 'foldkit/url'
import { beforeAll, describe, expect, test } from 'vitest'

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
    expect(page.title).toBe('Chaotic pendulum | Faah')
    expect(page.canonical).toBe('https://faah.me/thought/chaotic-pendulum/')
  })
})
