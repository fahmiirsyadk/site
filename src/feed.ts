import * as FeedPs from '../ps/output/Site.Feed/index.js'
import { type PostSummary } from './post.ts'

// Implementasinya ditulis di PureScript (ps/src/Site/Feed.purs). Anotasi di bawah
// adalah kontraknya: tsc menolak bila tipe hasil generator (ps/output/*/index.d.ts)
// tidak cocok dengan API yang dipakai modul lain.
export const feedXml: (posts: ReadonlyArray<PostSummary>) => string =
  FeedPs.feedXml

export const sitemapXml: (posts: ReadonlyArray<PostSummary>) => string =
  FeedPs.sitemapXml

export const robotsTxt: string = FeedPs.robotsTxt
