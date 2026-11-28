import { Head, type View } from '@effect/ui'
import { type Html, HtmlHead } from '@effect/ui/html'

import { type JsonLd } from '#ps/Site.Ffi.Meta'

type HeadEntry = View.HeadEntry<Html.Elements>

export const title = (text: string): HeadEntry => Head.title(text)

export const lang = (code: string): HeadEntry => HtmlHead.lang(code)

export const canonicalLink = (href: string): HeadEntry =>
  HtmlHead.link({ rel: 'canonical', href })

export const namedMeta =
  (name: string) =>
  (content: string): HeadEntry =>
    HtmlHead.meta({ name, content })

export const propertyMeta =
  (property: string) =>
  (content: string): HeadEntry =>
    HtmlHead.meta({ property, content })

export const jsonLd = (value: JsonLd): HeadEntry => HtmlHead.jsonLd(value)
