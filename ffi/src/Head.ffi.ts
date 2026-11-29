import { type View } from '@effect/ui'
import { type Html, HtmlHead } from '@effect/ui/html'

import { type JsonLd } from '#ps/Site.Ffi.Meta'

export const jsonLd = (value: JsonLd): View.HeadEntry<Html.Elements> =>
  HtmlHead.jsonLd(value)
