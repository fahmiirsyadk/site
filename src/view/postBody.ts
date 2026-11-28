import { type View } from '@effect/ui'
import { type Html } from '@effect/ui/html'

import {
  type BodyElement,
  type BodyNode,
  type BodySlice,
  isVoidBodyTag,
} from '../postBody.ts'

const elementView = <M>(
  h: Html.H<M>,
  { tag, attrs, children }: BodyElement,
): View.Content<M> =>
  isVoidBodyTag(tag)
    ? h[tag].attrs(attrs)
    : h[tag].attrs(attrs).children(children.map(node => nodeView(h, node)))

const nodeView = <M>(h: Html.H<M>, node: BodyNode): View.Content<M> | string =>
  typeof node === 'string' ? node : elementView(h, node)

// Satu slice body post, dari pohon node yang dibuat saat build.
export const PostSlice = <M>(
  h: Html.H<M>,
  slice: BodySlice,
): ReadonlyArray<View.Content<M> | string> =>
  slice.map(node => nodeView(h, node))
