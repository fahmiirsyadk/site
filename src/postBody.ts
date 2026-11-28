import { Schema } from 'effect'

// Effect UI tidak punya raw HTML, jadi body post disimpan sebagai pohon node:
// teks berupa string, elemen berupa { tag, attrs, children }. Pohon ini dibuat
// saat build dari HTML hasil markdown-it (plugins/htmlTree.ts) dan dirender
// lewat `postBodyView` di src/view/postBody.ts.

export const bodyTags = [
  'a',
  'b',
  'blockquote',
  'br',
  'canvas',
  'code',
  'del',
  'div',
  'em',
  'figcaption',
  'figure',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'kbd',
  'li',
  'ol',
  'p',
  'pre',
  's',
  'section',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'ul',
] as const

export const BodyTag = Schema.Literals(bodyTags)
export type BodyTag = typeof BodyTag.Type

export const isBodyTag = Schema.is(BodyTag)

// Elemen tanpa anak di HTML; view-nya tidak memanggil `.children`.
export const VoidBodyTag = Schema.Literals(['br', 'hr', 'img'])
export type VoidBodyTag = typeof VoidBodyTag.Type

export const isVoidBodyTag = Schema.is(VoidBodyTag)

export interface BodyElement {
  readonly tag: BodyTag
  readonly attrs: { readonly [name: string]: string }
  readonly children: ReadonlyArray<BodyNode>
}

export type BodyNode = string | BodyElement

export const BodyElement: Schema.Codec<BodyElement> = Schema.Struct({
  tag: BodyTag,
  attrs: Schema.Record(Schema.String, Schema.String),
  children: Schema.Array(
    Schema.suspend((): Schema.Codec<BodyNode> => BodyNode),
  ),
})

export const BodyNode: Schema.Codec<BodyNode> = Schema.Union([
  Schema.String,
  BodyElement,
])

export const BodySlice = Schema.Array(BodyNode)
export type BodySlice = typeof BodySlice.Type
