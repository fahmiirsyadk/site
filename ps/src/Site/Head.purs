-- | Tag `<meta>` halaman, dalam urutan tetap, untuk nilai `Meta` yang ada isinya.
-- |
-- | Dipakai dari TypeScript lewat `src/head.ts`; entri `Head`/`HtmlHead` Effect UI tetap di sana.
module Site.Head
  ( MetaAttribute
  , MetaTag
  , presentMetaTags
  ) where

import Prelude

import Data.Array as Array
import Data.Maybe (Maybe(..))
import Data.Number.Format as Number
import Data.Unit (Unit)
import EffectTS.Literal (Literal, literal, literalLabel)
import EffectTS.Option (toMaybe)
import Site.Meta (Meta)

-- | Dari `src/config.ts` lewat FFI (lihat `Head.js`).
foreign import githubProfileUrl :: String

foreign import siteName :: String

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
