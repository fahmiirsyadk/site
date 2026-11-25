import {
  feedPath,
  siteDescription,
  siteName,
  siteUrl,
  sitemapPath,
} from './config.ts'
import { escapeMarkup } from './markup.ts'
import { type PostSummary, firstPresent, newestFirst } from './post.ts'
import { AppRoute, canonicalForRoute, siteRoutes } from './route.ts'

const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8"?>'

const textElement = (name: string, value: string): string =>
  `<${name}>${escapeMarkup(value)}</${name}>`

const feedDate = (post: PostSummary): string => {
  const date = new Date(post.date)
  if (Number.isNaN(date.getTime())) {
    throw new Error(`post "${post.slug}" has an invalid date "${post.date}"`)
  }
  return date.toUTCString()
}

const feedItem = (post: PostSummary): string => {
  const url = canonicalForRoute(
    AppRoute.Post({ section: post.section, slug: post.slug }),
  )
  return [
    '<item>',
    textElement('title', post.title),
    textElement('link', url),
    `<guid isPermaLink="true">${escapeMarkup(url)}</guid>`,
    textElement(
      'description',
      firstPresent([post.excerpt, post.ogDescription], post.title),
    ),
    textElement('pubDate', feedDate(post)),
    '</item>',
  ].join('\n')
}

export const feedXml = (posts: ReadonlyArray<PostSummary>): string =>
  [
    xmlDeclaration,
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    textElement('title', siteName),
    textElement('link', `${siteUrl}/`),
    textElement('description', siteDescription),
    `<atom:link href="${siteUrl}${feedPath}" rel="self" type="application/rss+xml"/>`,
    ...[...posts].sort(newestFirst).map(feedItem),
    '</channel>',
    '</rss>',
    '',
  ].join('\n')

export const sitemapXml = (posts: ReadonlyArray<PostSummary>): string =>
  [
    xmlDeclaration,
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...siteRoutes([...posts].sort(newestFirst)).map(
      route => `<url>${textElement('loc', canonicalForRoute(route))}</url>`,
    ),
    '</urlset>',
    '',
  ].join('\n')

export const robotsTxt: string = [
  'User-agent: *',
  'Allow: /',
  `Sitemap: ${siteUrl}${sitemapPath}`,
  '',
].join('\n')
