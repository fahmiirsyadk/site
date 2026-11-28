import { Head } from '@effect/ui'
import { HtmlHead } from '@effect/ui/html'

import * as HeadPs from '../ps/output/Site.Head/index.js'
import { type Meta, jsonLdValue, metaForRoute } from './meta.ts'
import { type AppRoute, canonicalForRoute } from './route.ts'

export type MetaTag = Readonly<{
  attribute: 'name' | 'property'
  key: string
  content: string
}>

export type PageHead = Readonly<{
  meta: ReadonlyArray<MetaTag>
  structuredData: object
}>

// Daftar tag `<meta>` (urutan dan isinya) ditulis di PureScript (ps/src/Site/Head.purs).
// Anotasinya adalah kontrak terhadap tipe hasil generator.
const presentMetaTags: (meta: Meta) => ReadonlyArray<MetaTag> =
  HeadPs.presentMetaTags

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
