-- | Feed RSS, sitemap, dan robots.txt, dibangun sebagai string saat build.
-- |
-- | Dipakai dari TypeScript lewat `src/feed.ts`. Keluarannya harus identik byte-per-byte
-- | dengan versi TypeScript asli (join dengan `\n`, elemen kosong di akhir).
module Site.Feed
  ( Section
  , Summary
  , feedXml
  , sitemapXml
  , robotsTxt
  , feedPath
  , siteDescription
  , siteName
  , siteUrl
  , sitemapPath
  , postCanonical
  , siteCanonicals
  , feedDate
  , sortedCopy
  ) where

import Prelude

import Data.Array as Array
import Data.Function.Uncurried (Fn2, mkFn2, runFn2)
import Data.Unit (Unit)
import EffectTS.Literal (Literal)
import EffectTS.Option (Option)
import Site.Markup (escapeMarkup)
import Site.Post (firstPresent, newestFirst)

-- | Dari `src/config.ts`, `src/route.ts` dan `Feed.ffi.ts` lewat FFI (lihat `Feed.js`).
foreign import feedPath :: String

foreign import siteDescription :: String

foreign import siteName :: String

foreign import siteUrl :: String

foreign import sitemapPath :: String

foreign import postCanonical :: Fn2 Section String String

-- | Kanonik Home, tiap section, lalu tiap artikel (urutan `siteRoutes`).
foreign import siteCanonicals :: Array Summary -> Array String

-- | Melempar `Error` JS dengan pesan yang sama seperti versi TypeScript asli.
foreign import feedDate :: Fn2 String String String

-- | Salinan terurut dengan `Array.prototype.sort` JS.
foreign import sortedCopy :: forall a. Fn2 (Fn2 a a Number) (Array a) (Array a)

type Section = Literal ( thought :: Unit, lab :: Unit )

-- | Bentuk `PostSummary` Schema di TS (field yang tidak dipakai tetap dibawa agar
-- | `siteCanonicals` menerima daftar artikel tanpa kehilangan field).
type Summary =
  { slug :: String
  , title :: String
  , section :: Section
  , date :: String
  , dateLabel :: String
  , tags :: Array String
  , excerpt :: Option String
  , banner :: Option String
  , ogTitle :: Option String
  , ogDescription :: Option String
  , ogImage :: Option String
  , toc :: Array { id :: String, label :: String, level :: Int }
  }

xmlDeclaration :: String
xmlDeclaration = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"

textElement :: String -> String -> String
textElement name value = "<" <> name <> ">" <> escapeMarkup value <> "</" <> name <> ">"

lines :: Array String -> String
lines = Array.intercalate "\n"

newestSorted :: Array Summary -> Array Summary
newestSorted =
  runFn2 sortedCopy
    ( mkFn2 \left right ->
        runFn2 newestFirst { date: left.date } { date: right.date }
    )

feedItem :: Summary -> String
feedItem post =
  let
    url = runFn2 postCanonical post.section post.slug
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
          (siteCanonicals (newestSorted posts))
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
