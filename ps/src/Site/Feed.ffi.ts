import type { PostSummary } from '../../../src/post.ts'
import { canonicalForRoute, postRoute, siteRoutes } from '../../../src/route.ts'

export {
  feedPath,
  siteDescription,
  siteName,
  siteUrl,
  sitemapPath,
} from '../../../src/config.ts'

export const postCanonical = (section: PostSummary['section'], slug: string) =>
  canonicalForRoute(postRoute(section, slug))

export const siteCanonicals = (
  posts: ReadonlyArray<PostSummary>,
): ReadonlyArray<string> => siteRoutes(posts).map(canonicalForRoute)

export const feedDate = (slug: string, date: string): string => {
  const parsed = new Date(date)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`post "${slug}" has an invalid date "${date}"`)
  }
  return parsed.toUTCString()
}
