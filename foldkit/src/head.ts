import { Array, Option } from 'effect'

import { siteDescription, siteName, siteUrl } from './config'
import { publishedPosts } from './content'
import { type PostSummary } from './post'
import { AppRoute, routePath } from './route'

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const meta = (
  attribute: 'name' | 'property',
  key: string,
  content: string,
): string => `<meta ${attribute}="${key}" content="${escapeHtml(content)}">`

const absoluteUrl = (path: string): string => `${siteUrl}${path}`

const absoluteAsset = (source: string): string =>
  /^https?:\/\//.test(source) ? source : absoluteUrl(source)

const postCanonical = (summary: PostSummary): string =>
  absoluteUrl(
    routePath(AppRoute.Post({ section: summary.section, slug: summary.slug })),
  )

const postHead = (summary: PostSummary): string => {
  const description =
    Option.getOrUndefined(summary.ogDescription) ??
    Option.getOrUndefined(summary.excerpt) ??
    siteDescription
  const title = Option.getOrUndefined(summary.ogTitle) ?? summary.title
  const image =
    Option.getOrUndefined(summary.ogImage) ??
    Option.getOrUndefined(summary.banner)
  const imageUrl = image === undefined ? undefined : absoluteAsset(image)
  const canonical = postCanonical(summary)
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: title,
    description,
    datePublished: summary.date,
    url: canonical,
    publisher: { '@type': 'Organization', name: siteName },
    keywords: summary.tags.join(', '),
    ...(imageUrl === undefined ? {} : { image: imageUrl }),
  }
  return [
    meta('name', 'description', description),
    meta('property', 'og:type', 'article'),
    meta('property', 'og:site_name', siteName),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta(
      'name',
      'twitter:card',
      imageUrl === undefined ? 'summary' : 'summary_large_image',
    ),
    ...(imageUrl === undefined ? [] : [meta('property', 'og:image', imageUrl)]),
    `<script type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, '\\u003c')}</script>`,
  ].join('\n')
}

const siteHead = (): string =>
  [
    meta('name', 'description', siteDescription),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', siteName),
    meta('property', 'og:title', siteName),
    meta('property', 'og:description', siteDescription),
  ].join('\n')

export const pageHead = (canonical: string | undefined): string => {
  const post = Array.findFirst(
    publishedPosts,
    summary => postCanonical(summary) === canonical,
  )
  const pageMeta = Option.match(post, {
    onNone: siteHead,
    onSome: postHead,
  })
  return [
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    pageMeta,
  ].join('\n')
}
