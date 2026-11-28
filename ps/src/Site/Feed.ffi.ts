// Implementasi FFI untuk Site.Feed, ditulis sebagai TypeScript supaya `check-ffi` bisa
// memeriksa tipenya penuh. Dipakai lewat `Feed.js`; path import dihitung dari
// `ps/src/Site/` dan `ps/output/Site.Feed/` (kedalamannya sama, 3 tingkat dari root repo).
import type { PostSummary } from '../../../src/post.ts'
import { AppRoute, canonicalForRoute, siteRoutes } from '../../../src/route.ts'

export {
  feedPath,
  siteDescription,
  siteName,
  siteUrl,
  sitemapPath,
} from '../../../src/config.ts'

export const postCanonical = (section: PostSummary['section'], slug: string) =>
  canonicalForRoute(AppRoute.Post({ section, slug }))

export const siteCanonicals = (
  posts: ReadonlyArray<PostSummary>,
): ReadonlyArray<string> => siteRoutes(posts).map(canonicalForRoute)

// Lempar sinkron dengan pesan yang sama seperti versi TypeScript asli.
export const feedDate = (slug: string, date: string): string => {
  const parsed = new Date(date)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`post "${slug}" has an invalid date "${date}"`)
  }
  return parsed.toUTCString()
}

// `Array.prototype.sort` JS pada salinan, supaya perilaku pembanding (termasuk NaN) sama.
export const sortedCopy = <A>(
  compare: (left: A, right: A) => number,
  items: ReadonlyArray<A>,
): ReadonlyArray<A> => [...items].sort(compare)
