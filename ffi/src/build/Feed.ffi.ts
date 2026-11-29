export {
  feedPath,
  siteDescription,
  siteName,
  siteUrl,
  sitemapPath,
} from '#app/config.ts'

export const feedDate = (slug: string, date: string): string => {
  const parsed = new Date(date)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`post "${slug}" has an invalid date "${date}"`)
  }
  return parsed.toUTCString()
}
