import { type DefaultTreeAdapterTypes, parseFragment } from 'parse5'

import { type BodyNode, type BodySlice, isBodyTag } from '../src/postBody.ts'

type ChildNode = DefaultTreeAdapterTypes.ChildNode

const nodeOf = (node: ChildNode): ReadonlyArray<BodyNode> => {
  if (node.nodeName === '#text' && 'value' in node) {
    return [node.value]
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
      `the tag <${tag}> is not in src/postBody.ts bodyTags: add it there and to the view`,
    )
  }
  return [
    {
      tag,
      attrs: Object.fromEntries(
        node.attrs.map(({ name, value }) => [name, value]),
      ),
      children: node.childNodes.flatMap(nodeOf),
    },
  ]
}

// Mengubah satu slice HTML hasil markdown-it menjadi pohon node. Tag di luar
// `bodyTags` menggagalkan build, supaya tidak ada konten yang hilang diam-diam.
export const htmlToSlice = (html: string): BodySlice =>
  parseFragment(html).childNodes.flatMap(nodeOf)
