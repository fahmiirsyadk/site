import { Head } from '@effect/ui'
import { HtmlHead } from '@effect/ui/html'

import { jsonLdValue, metaForRoute } from './meta.ts'
import { type AppRoute, canonicalForRoute } from './route.ts'

import { type MetaTag, presentMetaTags } from '#ps/Site.Head'
import { type Meta } from '#ps/Site.Meta'

export type PageHead = Readonly<{
  meta: ReadonlyArray<MetaTag>
  structuredData: object
}>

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
