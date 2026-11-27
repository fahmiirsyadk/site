import { Array, Option } from 'effect'

import { findPost, registerLoadedPost } from './content'
import { type Post } from './post'
import { AppRoute } from './route'

const postBodySelector = '[data-post-body]'

const postSliceSelector = '[data-post-slice]'

const renderedBody = (slug: string): Option.Option<ReadonlyArray<string>> =>
  Option.fromNullishOr(
    document.querySelector<HTMLElement>(postBodySelector),
  ).pipe(
    Option.filter(element => element.dataset.postBody === slug),
    Option.map(element =>
      Array.map(
        Array.fromIterable(
          element.querySelectorAll<HTMLElement>(postSliceSelector),
        ),
        slice => slice.innerHTML,
      ),
    ),
  )

export const adoptRenderedPost = (route: AppRoute): Option.Option<Post> =>
  AppRoute.match<Option.Option<Post>>(route, {
    Home: () => Option.none(),
    Section: () => Option.none(),
    NotFound: () => Option.none(),
    Post: ({ section, slug }) =>
      Option.flatMap(findPost(section, slug), summary =>
        Option.map(renderedBody(slug), slices => {
          const post: Post = { ...summary, slices }
          registerLoadedPost(post)
          return post
        }),
      ),
  })
