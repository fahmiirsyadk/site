import { Array, Option, Record } from 'effect'

import { feedPath, githubProfileUrl, hollowMeshPath, siteName } from './config'
import { escapeMarkup } from './markup'
import { type Meta, jsonLdScript, metaForRoute } from './meta'
import { type AppRoute } from './route'
import { antiFlashScript } from './theme'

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
  structuredData: string
}>

const favicon = '<link rel="icon" href="/favicon.svg" type="image/svg+xml">'

const feedLink = `<link rel="alternate" type="application/rss+xml" title="${siteName} feed" href="${feedPath}">`

const fontPreload = (href: string, type: string): string =>
  `<link rel="preload" href="${href}" as="font" type="${type}" crossorigin="">`

const fontPreloads = [
  fontPreload('/fonts/InterVariable.woff2', 'font/woff2'),
  fontPreload('/fonts/InstrumentSerif-Regular.ttf', 'font/ttf'),
  fontPreload('/fonts/InstrumentSerif-Italic.ttf', 'font/ttf'),
]

const hollowMeshPreload = `<link rel="preload" href="${hollowMeshPath}" as="fetch" crossorigin="">`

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
  structuredData: jsonLdScript(route, meta),
})

export const pageHeadOf = (route: AppRoute): PageHead =>
  pageHeadFor(route, metaForRoute(route))

export const headTagSelectors: ReadonlyArray<string> = [
  ...Array.map(
    Record.values(metaKeys),
    ({ attribute, key }) => `meta[${attribute}="${key}"]`,
  ),
  'script[type="application/ld+json"]',
]

const metaMarkup = (tag: MetaTag): string =>
  `<meta ${tag.attribute}="${tag.key}" content="${escapeMarkup(tag.content)}">`

const structuredDataMarkup = (json: string): string =>
  `<script type="application/ld+json">${json}</script>`

export const headMarkup = (route: AppRoute): string => {
  const head = pageHeadOf(route)
  return [
    favicon,
    feedLink,
    ...fontPreloads,
    hollowMeshPreload,
    `<script>${antiFlashScript}</script>`,
    ...head.meta.map(metaMarkup),
    structuredDataMarkup(head.structuredData),
  ].join('\n')
}
