-----------------------------------------------------------------------------
{-# LANGUAGE OverloadedStrings #-}
-----------------------------------------------------------------------------
-- | Safe XML documents emitted by the native prerenderer.
--
-- Text.XHtml is used as a small XML-safe tree builder here.  The RSS and
-- sitemap values are never assembled by interpolating unescaped content:
-- titles, URLs, descriptions, and dates all pass through its text/attribute
-- serializer.
module Feed
  ( feedXml
  , feedXmlFor
  , sitemapXml
  , robotsTxt
  ) where
-----------------------------------------------------------------------------
import           Data.Time (ZonedTime, defaultTimeLocale, formatTime, parseTimeM)
import qualified Data.Text as T
import qualified Text.XHtml as X
-----------------------------------------------------------------------------
import qualified Site.Config as Config
import qualified Site.Content as Content
import qualified Site.Meta as Meta
import           Site.Route (Route (..))
import           Site.Content.Types (PublicationStatus (..), Post)
-----------------------------------------------------------------------------
feedXml :: String
feedXml = feedXmlFor Content.publishedPosts
-----------------------------------------------------------------------------
-- | Render only published posts, even when a caller supplies the complete
-- content catalog.  This makes the publication boundary explicit at the feed
-- writer rather than relying on every caller to pre-filter it.
feedXmlFor :: [Post] -> String
feedXmlFor posts =
  xmlDeclaration <> X.showHtmlFragment (rssNode published)
  where
    published = filter ((== Published) . Content.postStatus) posts
-----------------------------------------------------------------------------
rssNode :: [Post] -> X.Html
rssNode posts =
  (X.tag "rss" (X.tag "channel" (X.concatHtml channelChildren)))
    X.! [ X.strAttr "version" "2.0"
        , X.strAttr "xmlns:atom" "http://www.w3.org/2005/Atom"
        ]
  where
    channelChildren =
      [ textNode "title" (T.unpack Config.siteName)
      , textNode "link" (T.unpack Config.siteUrl <> "/")
      , textNode "description" (T.unpack Config.siteDescription)
      , atomSelfLink
      ]
      <> map itemNode posts
    atomSelfLink =
      (X.tag "atom:link" X.noHtml)
        X.! [ X.strAttr "href" (T.unpack Meta.feedUrl)
            , X.strAttr "rel" "self"
            , X.strAttr "type" "application/rss+xml"
            ]
    itemNode post = X.tag "item" (X.concatHtml
      [ textNode "title" (T.unpack (Content.postTitle post))
      , textNode "link" (canonical post)
      , (X.tag "guid" (X.stringToHtml (canonical post)))
          X.! [ X.strAttr "isPermaLink" "true" ]
      , textNode "description" (feedExcerpt post)
      , textNode "pubDate" (rfc822Date (Content.postDate post))
      ])
    canonical post = T.unpack (Meta.canonicalForRoute (postRoute post))
    postRoute post = Post (Content.postSection post) (Content.postSlug post)
-----------------------------------------------------------------------------
textNode :: String -> String -> X.Html
textNode name value = X.tag name (X.stringToHtml value)
-----------------------------------------------------------------------------
feedExcerpt :: Post -> String
feedExcerpt post = T.unpack (firstNonEmpty
  [ Content.postExcerpt post
  , Content.postOgDescription post
  , Content.postTitle post
  ])
  where
    firstNonEmpty = foldr (\candidate fallback ->
      if T.null candidate then fallback else candidate) ""
-----------------------------------------------------------------------------
-- | The compiler validates this ISO-8601 form before it emits a post.  A
-- malformed value remains a hard prerender error instead of silently writing
-- a non-RFC822 feed entry.
rfc822Date :: T.Text -> String
rfc822Date raw = case (parseTimeM True defaultTimeLocale
    "%Y-%m-%dT%H:%M:%S%z" (T.unpack raw) :: Maybe ZonedTime) of
  Nothing -> error ("invalid published date in feed: " <> T.unpack raw)
  Just date -> formatTime defaultTimeLocale "%a, %-d %b %Y %H:%M:%S %z" date
-----------------------------------------------------------------------------
sitemapXml :: String
sitemapXml = xmlDeclaration <> X.showHtmlFragment sitemapNode
  where
    sitemapNode =
      (X.tag "urlset" (X.concatHtml (map routeNode Meta.prerenderRoutes)))
        X.! [X.strAttr "xmlns" "http://www.sitemaps.org/schemas/sitemap/0.9"]
    routeNode route = X.tag "url"
      (textNode "loc" (T.unpack (Meta.canonicalForRoute route)))
-----------------------------------------------------------------------------
robotsTxt :: String
robotsTxt = unlines
  [ "User-agent: *"
  , "Allow: /"
  , "Sitemap: " <> T.unpack Config.siteUrl <> "/sitemap.xml"
  ]
-----------------------------------------------------------------------------
xmlDeclaration :: String
xmlDeclaration = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
