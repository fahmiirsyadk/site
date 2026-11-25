import { Option } from 'effect'

import {
  defaultSocialImage,
  githubDisplayName,
  githubProfileUrl,
  siteDescription,
  siteName,
  siteUrl,
} from './config'
import { findPost } from './content'
import { type PostSummary } from './post'
import { AppRoute, routePath } from './route'

export type Meta = Readonly<{
  title: string
  socialTitle: string
  description: string
  image: string
  type: 'website' | 'article'
  publishedAt: Option.Option<string>
  author: string
}>

const absoluteAsset = (source: string): string =>
  source.startsWith('http') ? source : `${siteUrl}${source}`

const firstPresent = (
  candidates: ReadonlyArray<Option.Option<string>>,
  fallback: string,
): string =>
  candidates
    .map(candidate => Option.getOrElse(candidate, () => ''))
    .find(value => value !== '') ?? fallback

const websiteMeta = (title: string, description: string): Meta => ({
  title,
  socialTitle: title,
  description,
  image: absoluteAsset(defaultSocialImage),
  type: 'website',
  publishedAt: Option.none(),
  author: githubDisplayName,
})

const notFoundMeta = (): Meta =>
  websiteMeta(`Not found - ${siteName}`, 'There is nothing at this address.')

const postMeta = (post: PostSummary): Meta => ({
  title: post.title,
  socialTitle: firstPresent([post.ogTitle], post.title),
  description: firstPresent(
    [post.ogDescription, post.excerpt],
    siteDescription,
  ),
  image: Option.match(post.ogImage, {
    onNone: () => absoluteAsset(defaultSocialImage),
    onSome: absoluteAsset,
  }),
  type: 'article',
  publishedAt: Option.some(post.date),
  author: githubDisplayName,
})

export const metaForRoute = (route: AppRoute): Meta =>
  AppRoute.match<Meta>(route, {
    Home: () => websiteMeta(siteName, siteDescription),
    Section: ({ section }) =>
      websiteMeta(`${section} - ${siteName}`, siteDescription),
    Post: ({ section, slug }) =>
      Option.match(findPost(section, slug), {
        onNone: notFoundMeta,
        onSome: postMeta,
      }),
    NotFound: notFoundMeta,
  })

export const canonicalForRoute = (route: AppRoute): string =>
  `${siteUrl}${routePath(route)}`

const person = {
  '@type': 'Person',
  name: githubDisplayName,
  url: githubProfileUrl,
}

const jsonLdValue = (route: AppRoute, meta: Meta): Record<string, unknown> => {
  const canonical = canonicalForRoute(route)
  return Option.match(meta.publishedAt, {
    onNone: () => ({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      url: siteUrl,
      description: meta.description,
      author: person,
    }),
    onSome: datePublished => ({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: meta.title,
      name: meta.title,
      description: meta.description,
      url: canonical,
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
      author: person,
      image: meta.image,
      datePublished,
    }),
  })
}

const escapeScript = (json: string): string =>
  json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')

export const jsonLdScript = (route: AppRoute, meta: Meta): string =>
  escapeScript(JSON.stringify(jsonLdValue(route, meta)))
