module Site.Head
  ( MetaAttribute
  , MetaTag
  , PageHead
  , presentMetaTags
  , metaForRoute
  , pageHeadFor
  , pageHeadOf
  , headEntries
  ) where

import Prelude

import Data.Array as Array
import Data.Maybe (Maybe(..), maybe)
import Data.Number.Format as Number
import Data.Unit (Unit)
import EffectTS.Literal (Literal, literal, literalLabel)
import EffectTS.Option (toMaybe)
import EffectTS.TaggedUnion (case_, on)
import Site.Config (githubProfileUrl, siteName)
import Site.Content (findPost)
import EffectUI.Head (HeadEntry, canonicalLink, lang, namedMeta, propertyMeta, title)
import Site.Ffi.Head (jsonLd)
import Site.Ffi.Meta (JsonLd)
import Site.Ffi.Route (Route, routeCase)
import Site.Meta (Meta, homeMeta, jsonLdOf, notFoundMeta, postMeta, sectionMeta)
import Site.Route (canonicalFor)

type MetaAttribute = Literal ( name :: Unit, property :: Unit )

type MetaTag = { attribute :: MetaAttribute, key :: String, content :: String }

type Slot = { attribute :: MetaAttribute, key :: String, value :: Meta -> Maybe String }

named :: String -> (Meta -> Maybe String) -> Slot
named key value = { attribute: literal @"name", key, value }

property :: String -> (Meta -> Maybe String) -> Slot
property key value = { attribute: literal @"property", key, value }

always :: (Meta -> String) -> Meta -> Maybe String
always field meta = Just (field meta)

image :: forall a. ({ width :: Number, height :: Number, mime :: String, alt :: String } -> a) -> Meta -> Maybe a
image field meta = map field (toMaybe meta.imageDetails)

slots :: Array Slot
slots =
  [ named "description" (always _.description)
  , named "author" (always _.author)
  , property "og:site_name" (always (const siteName))
  , property "og:type" (always \meta -> literalLabel meta.type)
  , property "og:title" (always _.socialTitle)
  , property "og:description" (always _.description)
  , property "og:image" (always _.image)
  , property "og:image:width" (image \details -> Number.toString details.width)
  , property "og:image:height" (image \details -> Number.toString details.height)
  , property "og:image:type" (image _.mime)
  , property "og:image:alt" (image _.alt)
  , property "article:published_time" (\meta -> toMaybe meta.publishedAt)
  , property "article:author" (\meta -> map (const githubProfileUrl) (toMaybe meta.publishedAt))
  , named "twitter:card" (always (const "summary_large_image"))
  , named "twitter:title" (always _.socialTitle)
  , named "twitter:description" (always _.description)
  , named "twitter:image" (always _.image)
  , named "twitter:image:alt" (image _.alt)
  ]

presentMetaTags :: Meta -> Array MetaTag
presentMetaTags meta =
  Array.mapMaybe
    (\slot -> map (\content -> { attribute: slot.attribute, key: slot.key, content }) (slot.value meta))
    slots

type PageHead = { meta :: Array MetaTag, structuredData :: JsonLd }

metaForRoute :: Route -> Meta
metaForRoute route = metaOf (routeCase route)
  where
  metaOf =
    case_
      # on @"Home" (\_ -> homeMeta)
      # on @"Section" (\{ section } -> sectionMeta section)
      # on @"Post" (\{ section, slug } -> maybe notFoundMeta postMeta (toMaybe (findPost section slug)))
      # on @"NotFound" (\_ -> notFoundMeta)

pageHeadFor :: Route -> Meta -> PageHead
pageHeadFor route meta =
  { meta: presentMetaTags meta
  , structuredData: jsonLdOf (canonicalFor route) meta
  }

pageHeadOf :: Route -> PageHead
pageHeadOf route = pageHeadFor route (metaForRoute route)

metaEntry :: MetaTag -> HeadEntry
metaEntry tag
  | tag.attribute == literal @"name" = namedMeta tag.key tag.content
  | otherwise = propertyMeta tag.key tag.content

headEntries :: Route -> Array HeadEntry
headEntries route =
  let
    meta = metaForRoute route
    head = pageHeadFor route meta
    canonical = canonicalFor route
  in
    [ title meta.title
    , lang "en"
    , canonicalLink canonical
    , propertyMeta "og:url" canonical
    ]
      <> map metaEntry head.meta
      <> [ jsonLd head.structuredData ]
