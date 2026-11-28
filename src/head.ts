import { Array, Option, Record } from 'effect'

import { Head } from '@effect/ui'
import { HtmlHead } from '@effect/ui/html'

import { githubProfileUrl, siteName } from './config.ts'
import { type Meta, jsonLdValue, metaForRoute } from './meta.ts'
import { type AppRoute, canonicalForRoute } from './route.ts'

type MetaKey = Readonly<{
  attribute: 'name' | 'property'
  key: string
}>

const metaKey = (attribute: MetaKey['attribute'], key: string): MetaKey => ({
  attribute,
  key,
})

const metaKeys = {
  description: metaKey('name', 'description'),
  author: metaKey('name', 'author'),
  ogSiteName: metaKey('property', 'og:site_name'),
  ogType: metaKey('property', 'og:type'),
  ogTitle: metaKey('property', 'og:title'),
  ogDescription: metaKey('property', 'og:description'),
  ogImage: metaKey('property', 'og:image'),
  ogImageWidth: metaKey('property', 'og:image:width'),
  ogImageHeight: metaKey('property', 'og:image:height'),
  ogImageType: metaKey('property', 'og:image:type'),
  ogImageAlt: metaKey('property', 'og:image:alt'),
  articlePublishedTime: metaKey('property', 'article:published_time'),
  articleAuthor: metaKey('property', 'article:author'),
  twitterCard: metaKey('name', 'twitter:card'),
  twitterTitle: metaKey('name', 'twitter:title'),
  twitterDescription: metaKey('name', 'twitter:description'),
  twitterImage: metaKey('name', 'twitter:image'),
  twitterImageAlt: metaKey('name', 'twitter:image:alt'),
}

type MetaSlot = keyof typeof metaKeys

export type MetaTag = MetaKey & Readonly<{ content: string }>

export type PageHead = Readonly<{
  meta: ReadonlyArray<MetaTag>
  structuredData: object
}>

const metaValues = (meta: Meta): Record<MetaSlot, Option.Option<string>> => ({
  description: Option.some(meta.description),
  author: Option.some(meta.author),
  ogSiteName: Option.some(siteName),
  ogType: Option.some(meta.type),
  ogTitle: Option.some(meta.socialTitle),
  ogDescription: Option.some(meta.description),
  ogImage: Option.some(meta.image),
  ogImageWidth: Option.map(meta.imageDetails, ({ width }) => String(width)),
  ogImageHeight: Option.map(meta.imageDetails, ({ height }) => String(height)),
  ogImageType: Option.map(meta.imageDetails, ({ mime }) => mime),
  ogImageAlt: Option.map(meta.imageDetails, ({ alt }) => alt),
  articlePublishedTime: meta.publishedAt,
  articleAuthor: Option.map(meta.publishedAt, () => githubProfileUrl),
  twitterCard: Option.some('summary_large_image'),
  twitterTitle: Option.some(meta.socialTitle),
  twitterDescription: Option.some(meta.description),
  twitterImage: Option.some(meta.image),
  twitterImageAlt: Option.map(meta.imageDetails, ({ alt }) => alt),
})

const presentMetaTags = (meta: Meta): ReadonlyArray<MetaTag> => {
  const values = metaValues(meta)
  return Array.getSomes(
    Array.map(Record.keys(metaKeys), slot =>
      Option.map(values[slot], content => ({ ...metaKeys[slot], content })),
    ),
  )
}

export const pageHeadFor = (route: AppRoute, meta: Meta): PageHead => ({
  meta: presentMetaTags(meta),
  structuredData: jsonLdValue(route, meta),
})

export const pageHeadOf = (route: AppRoute): PageHead =>
  pageHeadFor(route, metaForRoute(route))

const metaEntry = (tag: MetaTag): HtmlHead.Meta =>
  tag.attribute === 'name'
    ? HtmlHead.meta({ name: tag.key, content: tag.content })
    : HtmlHead.meta({ property: tag.key, content: tag.content })

// Head per halaman, dipakai option `head` di App. Effect UI menulisnya di
// server dan menyinkronkannya di browser setiap route berganti.
export const headEntries = (route: AppRoute) => {
  const meta = metaForRoute(route)
  const head = pageHeadFor(route, meta)
  const canonical = canonicalForRoute(route)
  return [
    Head.title(meta.title),
    HtmlHead.lang('en'),
    HtmlHead.link({ rel: 'canonical', href: canonical }),
    HtmlHead.meta({ property: 'og:url', content: canonical }),
    ...head.meta.map(metaEntry),
    HtmlHead.jsonLd(head.structuredData),
  ]
}
