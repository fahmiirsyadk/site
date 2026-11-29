import { Schema } from 'effect'
import { type DefaultTreeAdapterTypes, parseFragment } from 'parse5'

import { type BodyNode } from '#ps/Site.Ffi.BodyNode'
import { bodyTagSchema } from '#ps/Site.Post'

const isBodyTag = Schema.is(bodyTagSchema)

type ChildNode = DefaultTreeAdapterTypes.ChildNode

const nodeOf = (node: ChildNode): ReadonlyArray<BodyNode> => {
  if (node.nodeName === '#text' && 'value' in node) {
    return [{ _tag: 'Text', text: node.value }]
  }
  if (node.nodeName === '#comment') {
    return []
  }
  if (!('tagName' in node)) {
    throw new Error(`unexpected node "${node.nodeName}" in a post body`)
  }
  const tag = node.tagName
  if (!isBodyTag(tag)) {
    throw new Error(
      `the tag <${tag}> is not in BodyTags of Site.Ffi.BodyNode: add it there and to the view`,
    )
  }
  return [
    {
      _tag: 'Element',
      tag,
      attrs: node.attrs.map(({ name, value }) => ({ name, value })),
      children: node.childNodes.flatMap(nodeOf),
    },
  ]
}

export const htmlToSlice = (html: string): ReadonlyArray<BodyNode> =>
  parseFragment(html).childNodes.flatMap(nodeOf)
