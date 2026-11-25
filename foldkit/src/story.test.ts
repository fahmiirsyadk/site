import { Option } from 'effect'
import { Command, given, message, story } from 'foldkit/story'
import { fromString as parseUrl } from 'foldkit/url'
import { describe, test } from 'vitest'

import { LoadPost, Message, Model, update } from './main'
import { AppRoute } from './route'

const urlFor = (path: string) =>
  Option.getOrThrow(parseUrl(`https://faah.me${path}`))

const homeModel = Model.make({
  route: AppRoute.Home(),
  failedPostSlug: Option.none(),
})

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
    )
  })

  test('requests nothing for a path that is not a published post', () => {
    story(
      update,
      given(homeModel),
      message(
        Message.ChangedUrl({
          url: urlFor('/lab/everyone-is-narcissistic-today/'),
        }),
      ),
      Command.expectNone(),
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
