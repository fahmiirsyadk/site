-----------------------------------------------------------------------------
{-# LANGUAGE LambdaCase        #-}
{-# LANGUAGE OverloadedStrings #-}
-----------------------------------------------------------------------------
-- | The metadata catalog: one record per route, driving the document head,
-- social cards, structured data, the feed, and the canonical URL.
--
-- This module is pure.  The native document generator and the browser-side
-- metadata synchroniser both consume the same values, which keeps an SPA
-- transition from leaving the previous page's title or canonical URL behind.
module Site.Meta
  ( Meta (..)
  , metaForRoute
  , canonicalForRoute
  , feedPath
  , feedUrl
  , jsonLdScript
  , prerenderRoutes
  ) where
-----------------------------------------------------------------------------
import           Data.Maybe (fromMaybe)
import qualified Data.Text as T
import           Miso.JSON ((.=), ToJSON (toJSON), Value, encodePure, object)
import           Miso.String (MisoString, ms)
import qualified Miso.String as MS
-----------------------------------------------------------------------------
import qualified Site.Config as Config
import qualified Site.Content as Content
import           Site.Route (Route (..))
import qualified Site.Route as Route
import           Site.Section (sectionName)
import qualified Site.Social.Generated as Social
-----------------------------------------------------------------------------
data Meta = Meta
  { metaTitle       :: MisoString
  -- ^ The document title, normally the post's frontmatter title.
  , metaSocialTitle :: MisoString
  -- ^ Optional social title.  Open Graph/Twitter may be more descriptive than
  -- the short title shown in the document and in the article itself.
  , metaDescription :: MisoString
  , metaImage       :: MisoString
  -- ^ Absolute URL, so the card works from any route depth.
  , metaImageWidth  :: Int
  -- ^ Zero when a remote override has no locally validated dimensions.
  , metaImageHeight :: Int
  , metaImageType   :: MisoString
  -- ^ Empty when a remote override has no locally validated MIME type.
  , metaImageAlt    :: MisoString
  -- ^ Empty when a remote override has no locally validated alt text.
  , metaType        :: MisoString
  -- ^ Open Graph type: @website@ or @article@.
  , metaPublishedAt :: Maybe MisoString
  -- ^ ISO-8601 publication time for article metadata and JSON-LD.
  , metaAuthor      :: MisoString
  } deriving (Show, Eq)
-----------------------------------------------------------------------------
defaultMeta :: Meta
defaultMeta = withAsset Social.defaultSocialImage $ Meta
  { metaTitle       = Config.siteName
  , metaSocialTitle = Config.siteName
  , metaDescription = Config.siteDescription
  , metaImage       = ""
  , metaImageWidth  = 0
  , metaImageHeight = 0
  , metaImageType   = ""
  , metaImageAlt    = ""
  , metaType        = "website"
  , metaPublishedAt = Nothing
  , metaAuthor      = Config.githubDisplayName
  }
-----------------------------------------------------------------------------
-- | Mirrors the source site's titles where the page still exists: @Faah@,
-- @thought - Faah@, @lab - Faah@, @Not found - Faah@.  Posts use their
-- frontmatter title for the document and reserve @ogTitle@ for social cards.
metaForRoute :: Route -> Meta
metaForRoute = \case
  Home            -> defaultMeta
  Section section -> defaultMeta
    { metaTitle       = ms (sectionName section) <> " - " <> Config.siteName
    , metaSocialTitle = ms (sectionName section) <> " - " <> Config.siteName
    }
  Post section slug ->
    maybe notFoundMeta postMeta (Content.findPost section slug)
  NotFound _      -> notFoundMeta
-----------------------------------------------------------------------------
notFoundMeta :: Meta
notFoundMeta = defaultMeta
  { metaTitle       = "Not found - " <> Config.siteName
  , metaSocialTitle = "Not found - " <> Config.siteName
  , metaDescription = "There is nothing at this address."
  }
-----------------------------------------------------------------------------
postMeta :: Content.Post -> Meta
postMeta post = postImage post $ Meta
  { metaTitle       = ms (Content.postTitle post)
  , metaSocialTitle = ms (firstOf
        [ Content.postOgTitle post
        , Content.postTitle post
        ])
  , metaDescription = ms (firstOf
        [ Content.postOgDescription post
        , Content.postExcerpt post
        , toText Config.siteDescription
        ])
  , metaImage       = ""
  , metaImageWidth  = 0
  , metaImageHeight = 0
  , metaImageType   = ""
  , metaImageAlt    = ""
  , metaType        = "article"
  , metaPublishedAt = Just (ms (Content.postDate post))
  , metaAuthor      = Config.githubDisplayName
  }
  where
    firstOf = foldr (\candidate fallback ->
      if candidate == "" then fallback else candidate) ""
    toText = T.pack . MS.unpack
-----------------------------------------------------------------------------
-- | Prefer an explicitly validated local @ogImage@, then the generated
-- route-scoped card, and finally the site-level card.  The route-scoped
-- generated record is authoritative for local overrides: a global source-path
-- lookup could attach another post's alt text when banners are reused.  A
-- remote frontmatter override has no generated local asset record, so retain
-- its URL and leave dimensions/MIME/alt empty rather than describing a
-- different generated card.
postImage :: Content.Post -> Meta -> Meta
postImage post meta
  | not (T.null rawOgImage) && remoteUrl rawOgImage = meta
      { metaImage = ms rawOgImage
      , metaImageWidth = 0
      , metaImageHeight = 0
      , metaImageType = ""
      , metaImageAlt = ""
      }
  | otherwise = withAsset (routeAsset post) meta
  where
    rawOgImage = Content.postOgImage post
    routeAsset value = case Social.socialImageForRoute
        (Content.postSection value) (Content.postSlug value) of
      Nothing -> Social.defaultSocialImage
      Just image -> fromMaybe (Social.socialImageCard image)
        (Social.socialImageOgImage image)
    remoteUrl image =
      let lower = T.toLower image
      in T.isPrefixOf "http://" lower
         || T.isPrefixOf "https://" lower
-----------------------------------------------------------------------------
withAsset :: Social.SocialAsset -> Meta -> Meta
withAsset asset meta = meta
  { metaImage       = absoluteImage (Social.socialAssetPath asset)
  , metaImageWidth  = Social.socialAssetWidth asset
  , metaImageHeight = Social.socialAssetHeight asset
  , metaImageType   = ms (Social.socialAssetMime asset)
  , metaImageAlt    = ms (Social.socialAssetAlt asset)
  }
  where
    absoluteImage image
      | T.isPrefixOf "http" image = ms image
      | otherwise = Config.siteUrl <> ms image
-----------------------------------------------------------------------------
-- | Every route path already carries its trailing slash, which is the
-- canonical form the deployed site serves.
canonicalForRoute :: Route -> MisoString
canonicalForRoute route = Config.siteUrl <> Route.routePath route
-----------------------------------------------------------------------------
feedPath :: MisoString
feedPath = "/feed.xml"
-----------------------------------------------------------------------------
feedUrl :: MisoString
feedUrl = Config.siteUrl <> feedPath
-----------------------------------------------------------------------------
-- | JSON-LD embedded in a @script@ element.  Values are assembled as a JSON
-- value and serialized by Miso's JSON encoder; the final replacements protect
-- the HTML script context from a hostile string such as @</script>@ without
-- changing the value seen by a JSON parser.
jsonLdScript :: Route -> Meta -> MisoString
jsonLdScript route meta = escapeScript (encodePure (jsonLdValue route meta))
-----------------------------------------------------------------------------
jsonLdValue :: Route -> Meta -> Value
jsonLdValue route meta
  | metaType meta == "article" = object
      (["@context" .= ("https://schema.org" :: MisoString)
      , "@type" .= ("BlogPosting" :: MisoString)
      , "headline" .= metaTitle meta
      , "name" .= metaTitle meta
      , "description" .= metaDescription meta
      , "url" .= canonical
      , "mainEntityOfPage" .= object
          [ "@type" .= ("WebPage" :: MisoString)
          , "@id" .= canonical
          ]
      , "author" .= person
      , "image" .= imageValue
      ] <> publishedField)
  | otherwise = object
      [ "@context" .= ("https://schema.org" :: MisoString)
      , "@type" .= ("WebSite" :: MisoString)
      , "name" .= Config.siteName
      , "url" .= Config.siteUrl
      , "description" .= metaDescription meta
      , "author" .= person
      ]
  where
    canonical = canonicalForRoute route
    person = object
      [ "@type" .= ("Person" :: MisoString)
      , "name" .= metaAuthor meta
      , "url" .= Config.githubProfileUrl
      ]
    imageValue
      | hasImageDetails meta = object
          [ "@type" .= ("ImageObject" :: MisoString)
          , "url" .= metaImage meta
          , "contentUrl" .= metaImage meta
          , "width" .= metaImageWidth meta
          , "height" .= metaImageHeight meta
          , "encodingFormat" .= metaImageType meta
          , "caption" .= metaImageAlt meta
          ]
      | otherwise = toJSON (metaImage meta)
    publishedField = case metaPublishedAt meta of
      Nothing -> []
      Just date -> ["datePublished" .= date]

hasImageDetails :: Meta -> Bool
hasImageDetails meta = metaImageWidth meta > 0
                    && metaImageHeight meta > 0
                    && metaImageType meta /= ""
                    && metaImageAlt meta /= ""
-----------------------------------------------------------------------------
escapeScript :: MisoString -> MisoString
escapeScript = MS.pack . concatMap escape . MS.unpack
  where
    escape '<' = "\\u003c"
    escape '>' = "\\u003e"
    escape '&' = "\\u0026"
    escape '\x2028' = "\\u2028"
    escape '\x2029' = "\\u2029"
    escape char = [char]
-----------------------------------------------------------------------------
-- | Routes the prerender generator writes to disk: the fixed pages plus every
-- published post.
prerenderRoutes :: [Route]
prerenderRoutes =
  [ Home
  , Section Config.thoughtSection
  , Section Config.labSection
  ]
  <> [ Post (Content.postSection post) (ms (Content.postSlug post))
     | post <- Content.publishedPosts
     ]
