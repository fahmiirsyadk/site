import { Array, Option, Record } from 'effect'

import { siteDescription, siteName, siteUrl } from './config'
import { findPost, publishedPosts } from './content'
import { type PostSummary } from './post'
import { AppRoute, routePath } from './route'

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
  ogType: metaKey('property', 'og:type'),
  ogSiteName: metaKey('property', 'og:site_name'),
  ogTitle: metaKey('property', 'og:title'),
  ogDescription: metaKey('property', 'og:description'),
  twitterCard: metaKey('name', 'twitter:card'),
  ogImage: metaKey('property', 'og:image'),
}

type MetaSlot = keyof typeof metaKeys

type JsonObject = Readonly<{ [key: string]: unknown }>

export type PageHead = Readonly<{
  meta: { readonly [Slot in MetaSlot]: Option.Option<string> }
  structuredData: Option.Option<JsonObject>
}>

export type MetaTag = Readonly<{
  attribute: 'name' | 'property'
  key: string
  content: string
}>

const favicon = '<link rel="icon" href="/favicon.svg" type="image/svg+xml">'

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const absoluteUrl = (path: string): string => `${siteUrl}${path}`

const absoluteAsset = (source: string): string =>
  /^https?:\/\//.test(source) ? source : absoluteUrl(source)

const postCanonical = (summary: PostSummary): string =>
  absoluteUrl(
    routePath(AppRoute.Post({ section: summary.section, slug: summary.slug })),
  )

const postHead = (summary: PostSummary): PageHead => {
  const description =
    Option.getOrUndefined(summary.ogDescription) ??
    Option.getOrUndefined(summary.excerpt) ??
    siteDescription
  const title = Option.getOrUndefined(summary.ogTitle) ?? summary.title
  const image =
    Option.getOrUndefined(summary.ogImage) ??
    Option.getOrUndefined(summary.banner)
  const imageUrl = image === undefined ? undefined : absoluteAsset(image)
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: title,
    description,
    datePublished: summary.date,
    url: postCanonical(summary),
    publisher: { '@type': 'Organization', name: siteName },
    keywords: summary.tags.join(', '),
    ...(imageUrl === undefined ? {} : { image: imageUrl }),
  }
  return {
    meta: {
      description: Option.some(description),
      ogType: Option.some('article'),
      ogSiteName: Option.some(siteName),
      ogTitle: Option.some(title),
      ogDescription: Option.some(description),
      twitterCard: Option.some(
        imageUrl === undefined ? 'summary' : 'summary_large_image',
      ),
      ogImage: Option.fromUndefinedOr(imageUrl),
    },
    structuredData: Option.some(structuredData),
  }
}

const siteHead = (): PageHead => ({
  meta: {
    description: Option.some(siteDescription),
    ogType: Option.some('website'),
    ogSiteName: Option.some(siteName),
    ogTitle: Option.some(siteName),
    ogDescription: Option.some(siteDescription),
    twitterCard: Option.none(),
    ogImage: Option.none(),
  },
  structuredData: Option.none(),
})

export const pageHeadOf = (route: AppRoute): PageHead =>
  AppRoute.match<PageHead>(route, {
    Home: () => siteHead(),
    NotFound: () => siteHead(),
    Post: ({ section, slug }) =>
      Option.match(findPost(section, slug), {
        onNone: () => siteHead(),
        onSome: postHead,
      }),
  })

export const pageHeadOfCanonical = (canonical: string | undefined): PageHead =>
  Option.match(
    Array.findFirst(
      publishedPosts,
      summary => postCanonical(summary) === canonical,
    ),
    {
      onNone: () => siteHead(),
      onSome: postHead,
    },
  )

export const presentMetaTags = (head: PageHead): ReadonlyArray<MetaTag> =>
  Array.getSomes(
    Array.map(Record.keys(metaKeys), slot =>
      Option.map(head.meta[slot], content => ({ ...metaKeys[slot], content })),
    ),
  )

export const headTagSelectors: ReadonlyArray<string> = [
  ...Array.map(
    Record.values(metaKeys),
    ({ attribute, key }) => `meta[${attribute}="${key}"]`,
  ),
  'script[type="application/ld+json"]',
]

export const structuredDataJson = (data: JsonObject): string =>
  JSON.stringify(data).replace(/</g, '\\u003c')

const metaMarkup = (tag: MetaTag): string =>
  `<meta ${tag.attribute}="${tag.key}" content="${escapeHtml(tag.content)}">`

const structuredDataMarkup = (data: JsonObject): string =>
  `<script type="application/ld+json">${structuredDataJson(data)}</script>`

export const headMarkup = (head: PageHead): string =>
  [
    favicon,
    ...presentMetaTags(head).map(metaMarkup),
    ...Option.match(head.structuredData, {
      onNone: () => [],
      onSome: data => [structuredDataMarkup(data)],
    }),
  ].join('\n')
