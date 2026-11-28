import { Option } from 'effect'

import * as MetaPs from '../ps/output/Site.Meta/index.js'
import { findPost } from './content'
import { type PostSummary, type Section } from './post'
import { AppRoute, canonicalForRoute } from './route'

export type ImageDetails = Readonly<{
  width: number
  height: number
  mime: string
  alt: string
}>

export type Meta = Readonly<{
  title: string
  socialTitle: string
  description: string
  image: string
  imageDetails: Option.Option<ImageDetails>
  type: 'website' | 'article'
  publishedAt: Option.Option<string>
  author: string
}>

// Isi meta dan JSON-LD ditulis di PureScript (ps/src/Site/Meta.purs); di sini hanya
// pencocokan route. Anotasi di bawah adalah kontraknya terhadap hasil generator.
const homeMeta: Meta = MetaPs.homeMeta

const sectionMeta: (section: Section) => Meta = MetaPs.sectionMeta

const postMeta: (post: PostSummary) => Meta = MetaPs.postMeta

const notFoundMeta: Meta = MetaPs.notFoundMeta

export const metaForRoute = (route: AppRoute): Meta =>
  AppRoute.match(route, {
    Home: () => homeMeta,
    Section: ({ params }) => sectionMeta(params.section),
    Post: ({ params }) =>
      Option.match(findPost(params.section, params.slug), {
        onNone: () => notFoundMeta,
        onSome: postMeta,
      }),
    NotFound: () => notFoundMeta,
  })

// Objek JSON-LD halaman (`WebSite` atau `BlogPosting`). HtmlHead.jsonLd yang
// meng-escape-nya untuk <script>.
export const jsonLdValue = (route: AppRoute, meta: Meta): object =>
  MetaPs.jsonLdOf(canonicalForRoute(route), meta)
