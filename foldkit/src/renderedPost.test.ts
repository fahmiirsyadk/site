import { Option } from 'effect'
import { afterEach, describe, expect, test } from 'vitest'

import { findLoadedPost } from './content'
import { adoptRenderedPost } from './renderedPost'
import { AppRoute } from './route'

const renderPostBody = (slug: string, html: string): void => {
  document.body.innerHTML = `<div class="post-prose" data-post-body="${slug}">${html}</div>`
}

const chaoticPendulum = AppRoute.Post({
  section: 'thought',
  slug: 'chaotic-pendulum',
})

describe('adoptRenderedPost', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  test('takes the body and summary from the server markup of the current post', () => {
    renderPostBody('chaotic-pendulum', '<p>Server body</p>')

    const adopted = Option.getOrThrow(adoptRenderedPost(chaoticPendulum))

    expect(adopted.html).toBe('<p>Server body</p>')
    expect(adopted.slug).toBe('chaotic-pendulum')
    expect(adopted.section).toBe('thought')
    expect(Option.getOrThrow(findLoadedPost('chaotic-pendulum')).html).toBe(
      '<p>Server body</p>',
    )
  })

  test('never adopts markup that belongs to another post', () => {
    renderPostBody('reconstruct', '<p>Another post</p>')

    expect(Option.isNone(adoptRenderedPost(chaoticPendulum))).toBe(true)
  })

  test('finds nothing when the page carries no server body', () => {
    expect(Option.isNone(adoptRenderedPost(chaoticPendulum))).toBe(true)
  })

  test('adopts nothing for a post that is not published in that section', () => {
    renderPostBody('chaotic-pendulum', '<p>Server body</p>')

    expect(
      Option.isNone(
        adoptRenderedPost(
          AppRoute.Post({ section: 'lab', slug: 'chaotic-pendulum' }),
        ),
      ),
    ).toBe(true)
  })
})
