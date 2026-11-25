import { Option } from 'effect'

import { findPost, registerLoadedPost } from './content'
import { type Post } from './post'
import { AppRoute } from './route'

const postBodySelector = '[data-post-body]'

const renderedBody = (slug: string): Option.Option<string> =>
  Option.fromNullishOr(
    document.querySelector<HTMLElement>(postBodySelector),
  ).pipe(
    Option.filter(element => element.dataset.postBody === slug),
    Option.map(element => element.innerHTML),
  )

export const adoptRenderedPost = (route: AppRoute): Option.Option<Post> =>
  AppRoute.match<Option.Option<Post>>(route, {
    Home: () => Option.none(),
    Section: () => Option.none(),
    NotFound: () => Option.none(),
    Post: ({ section, slug }) =>
      Option.flatMap(findPost(section, slug), summary =>
        Option.map(renderedBody(slug), html => {
          const post: Post = { ...summary, html }
          registerLoadedPost(post)
          return post
        }),
      ),
  })
