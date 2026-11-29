module Site.Feed
  ( feedXml
  , sitemapXml
  , robotsTxt
  ) where

import Prelude

import Data.Array as Array
import Data.Function.Uncurried (runFn2)
import Site.Config (feedPath, siteDescription, siteName, siteUrl, sitemapPath)
import Site.Markup (escapeMarkup)
import Site.Post (firstPresent, newestSorted)
import Site.Ffi.Post (Summary)
import Site.Ffi.Feed (feedDate)
import Site.Ffi.Route (postRoute)
import Site.Route (canonicalFor, siteRoutes)

xmlDeclaration :: String
xmlDeclaration = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"

textElement :: String -> String -> String
textElement name value = "<" <> name <> ">" <> escapeMarkup value <> "</" <> name <> ">"

lines :: Array String -> String
lines = Array.intercalate "\n"

feedItem :: Summary -> String
feedItem post =
  let
    url = canonicalFor (postRoute post.section post.slug)
  in
    lines
      [ "<item>"
      , textElement "title" post.title
      , textElement "link" url
      , "<guid isPermaLink=\"true\">" <> escapeMarkup url <> "</guid>"
      , textElement "description"
          (runFn2 firstPresent [ post.excerpt, post.ogDescription ] post.title)
      , textElement "pubDate" (runFn2 feedDate post.slug post.date)
      , "</item>"
      ]

feedXml :: Array Summary -> String
feedXml posts =
  lines
    ( [ xmlDeclaration
      , "<rss version=\"2.0\" xmlns:atom=\"http://www.w3.org/2005/Atom\">"
      , "<channel>"
      , textElement "title" siteName
      , textElement "link" (siteUrl <> "/")
      , textElement "description" siteDescription
      , "<atom:link href=\"" <> siteUrl <> feedPath <> "\" rel=\"self\" type=\"application/rss+xml\"/>"
      ]
        <> map feedItem (newestSorted posts)
        <>
          [ "</channel>"
          , "</rss>"
          , ""
          ]
    )

sitemapXml :: Array Summary -> String
sitemapXml posts =
  lines
    ( [ xmlDeclaration
      , "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">"
      ]
        <> map (\url -> "<url>" <> textElement "loc" url <> "</url>")
          (map canonicalFor (siteRoutes (newestSorted posts)))
        <>
          [ "</urlset>"
          , ""
          ]
    )

robotsTxt :: String
robotsTxt =
  lines
    [ "User-agent: *"
    , "Allow: /"
    , "Sitemap: " <> siteUrl <> sitemapPath
    , ""
    ]
