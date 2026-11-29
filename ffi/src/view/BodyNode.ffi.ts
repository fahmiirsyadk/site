import { type Schema } from 'effect'

import { type BodyNode, BodySlice } from '#app/postBody.ts'

export const bodySliceSchema: Schema.Codec<
  ReadonlyArray<BodyNode>,
  unknown
> = BodySlice

type Attr = { readonly name: string; readonly value: string }

type Element = {
  readonly tag: string
  readonly attrs: ReadonlyArray<Attr>
  readonly children: ReadonlyArray<BodyNode>
}

export const matchBodyNode =
  <A>(onText: (text: string) => A) =>
  (onElement: (element: Element) => A) =>
  (node: BodyNode): A =>
    typeof node === 'string'
      ? onText(node)
      : onElement({
          tag: node.tag,
          attrs: Object.entries(node.attrs).map(([name, value]) => ({
            name,
            value,
          })),
          children: node.children,
        })
