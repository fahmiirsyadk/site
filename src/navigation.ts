import { Schema } from 'effect'
import { defineTaggedUnion } from 'foldkit/schema'
import { Url } from 'foldkit/url'

export const Navigation = defineTaggedUnion({
  Settled: {},
  Leaving: { url: Url, revision: Schema.Int },
})
export type Navigation = typeof Navigation.Type
