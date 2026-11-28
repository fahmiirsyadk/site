import * as FeedPs from '../ps/output/Site.Feed/index.js'
import { type PostSummary } from './post.ts'

export const feedXml: (posts: ReadonlyArray<PostSummary>) => string =
  FeedPs.feedXml

export const sitemapXml: (posts: ReadonlyArray<PostSummary>) => string =
  FeedPs.sitemapXml

export const robotsTxt: string = FeedPs.robotsTxt
