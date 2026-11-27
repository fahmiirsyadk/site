import { Option } from 'effect'

import {
  defaultSocialImage,
  githubDisplayName,
  githubProfileUrl,
  siteDescription,
  siteName,
  siteUrl,
  socialCardHeight,
  socialCardMime,
  socialCardWidth,
} from './config'
import { findPost } from './content'
import {
  type PostSummary,
  firstPresent,
  socialCardAlt,
  socialCardPath,
} from './post'
import { AppRoute, canonicalForRoute } from './route'

export type ImageDetails = Readonly<{
  width: number
  height: number
  mime: string
  alt: string
}>

export type Meta = Readonly<{
  title: string
  socialTitle: string
  description: string
  image: string
  imageDetails: Option.Option<ImageDetails>
  type: 'website' | 'article'
  publishedAt: Option.Option<string>
  author: string
}>

const absoluteAsset = (path: string): string => `${siteUrl}${path}`

const cardDetails = (alt: string): Option.Option<ImageDetails> =>
  Option.some({
    width: socialCardWidth,
    height: socialCardHeight,
    mime: socialCardMime,
    alt,
  })

const websiteMeta = (title: string, description: string): Meta => ({
  title,
  socialTitle: title,
  description,
  image: absoluteAsset(defaultSocialImage),
  imageDetails: cardDetails(siteName),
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
  image: absoluteAsset(socialCardPath(post)),
  imageDetails: cardDetails(socialCardAlt(post)),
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
      image: Option.match(meta.imageDetails, {
        onNone: () => meta.image,
        onSome: ({ width, height, mime, alt }) => ({
          '@type': 'ImageObject',
          url: meta.image,
          contentUrl: meta.image,
          width,
          height,
          encodingFormat: mime,
          caption: alt,
        }),
      }),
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
