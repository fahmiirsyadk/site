-- | Meta halaman (judul, deskripsi, gambar kartu sosial) dan nilai JSON-LD-nya.
-- |
-- | Dipakai dari TypeScript lewat `src/meta.ts`; pencocokan `AppRoute` tetap di sana.
module Site.Meta
  ( ImageDetails
  , PageType
  , Meta
  , JsonLd
  , homeMeta
  , sectionMeta
  , postMeta
  , notFoundMeta
  , jsonLdOf
  ) where

import Prelude

import Data.Function.Uncurried (Fn2, mkFn2, runFn2)
import Data.Maybe (Maybe(..))
import Data.Unit (Unit)
import EffectTS.Literal (Literal, literal, literalLabel)
import EffectTS.Option (Option, none, some, toMaybe)
import Site.Post (Section, Summary, firstPresent, socialCardAlt, socialCardPath)

-- | Dari `src/config.ts` lewat FFI (lihat `Meta.js`).
foreign import defaultSocialImage :: String

foreign import githubDisplayName :: String

foreign import githubProfileUrl :: String

foreign import siteDescription :: String

foreign import siteName :: String

foreign import siteUrl :: String

foreign import socialCardHeight :: Number

foreign import socialCardMime :: String

foreign import socialCardWidth :: Number

type ImageDetails =
  { width :: Number
  , height :: Number
  , mime :: String
  , alt :: String
  }

type PageType = Literal ( website :: Unit, article :: Unit )

type Meta =
  { title :: String
  , socialTitle :: String
  , description :: String
  , image :: String
  , imageDetails :: Option ImageDetails
  , type :: PageType
  , publishedAt :: Option String
  , author :: String
  }

absoluteAsset :: String -> String
absoluteAsset path = siteUrl <> path

cardDetails :: String -> Option ImageDetails
cardDetails alt =
  some { width: socialCardWidth, height: socialCardHeight, mime: socialCardMime, alt }

websiteMeta :: String -> String -> Meta
websiteMeta title description =
  { title
  , socialTitle: title
  , description
  , image: absoluteAsset defaultSocialImage
  , imageDetails: cardDetails siteName
  , type: literal @"website"
  , publishedAt: none
  , author: githubDisplayName
  }

homeMeta :: Meta
homeMeta = websiteMeta siteName siteDescription

sectionMeta :: Section -> Meta
sectionMeta section = websiteMeta (literalLabel section <> " - " <> siteName) siteDescription

notFoundMeta :: Meta
notFoundMeta = websiteMeta ("Not found - " <> siteName) "There is nothing at this address."

postMeta :: Summary -> Meta
postMeta post =
  { title: post.title
  , socialTitle: runFn2 firstPresent [ post.ogTitle ] post.title
  , description: runFn2 firstPresent [ post.ogDescription, post.excerpt ] siteDescription
  , image: absoluteAsset (socialCardPath { section: literalLabel post.section, slug: post.slug })
  , imageDetails: cardDetails (socialCardAlt { title: post.title })
  , type: literal @"article"
  , publishedAt: some post.date
  , author: githubDisplayName
  }

--------------------------------------------------------------------------------
-- JSON-LD

-- | Objek JSON-LD biasa di runtime (salah satu bentuk di bawah). Opaque di sini karena
-- | bentuknya berbeda per jenis halaman; `HtmlHead.jsonLd` yang meng-escape-nya.
foreign import data JsonLd :: Type

-- | `image` JSON-LD: URL saja, atau `ImageObject`.
foreign import data ImageLd :: Type

type Person = { "@type" :: String, name :: String, url :: String }

type ImageObject =
  { "@type" :: String
  , url :: String
  , contentUrl :: String
  , width :: Number
  , height :: Number
  , encodingFormat :: String
  , caption :: String
  }

type WebSite =
  { "@context" :: String
  , "@type" :: String
  , name :: String
  , url :: String
  , description :: String
  , author :: Person
  }

type BlogPosting =
  { "@context" :: String
  , "@type" :: String
  , headline :: String
  , name :: String
  , description :: String
  , url :: String
  , mainEntityOfPage :: { "@type" :: String, "@id" :: String }
  , author :: Person
  , image :: ImageLd
  , datePublished :: String
  }

-- | Fungsi identitas di runtime (lihat `Meta.js`); hanya mengubah tipe ke yang opaque.
foreign import webSiteLd :: WebSite -> JsonLd

foreign import blogPostingLd :: BlogPosting -> JsonLd

foreign import imageUrlLd :: String -> ImageLd

foreign import imageObjectLd :: ImageObject -> ImageLd

person :: Person
person = { "@type": "Person", name: githubDisplayName, url: githubProfileUrl }

imageOf :: Meta -> ImageLd
imageOf meta = case toMaybe meta.imageDetails of
  Nothing -> imageUrlLd meta.image
  Just { width, height, mime, alt } ->
    imageObjectLd
      { "@type": "ImageObject"
      , url: meta.image
      , contentUrl: meta.image
      , width
      , height
      , encodingFormat: mime
      , caption: alt
      }

-- | `BlogPosting` untuk halaman yang punya tanggal terbit, `WebSite` untuk yang lain.
jsonLdOf :: Fn2 String Meta JsonLd
jsonLdOf = mkFn2 \canonical meta -> case toMaybe meta.publishedAt of
  Nothing ->
    webSiteLd
      { "@context": "https://schema.org"
      , "@type": "WebSite"
      , name: siteName
      , url: siteUrl
      , description: meta.description
      , author: person
      }
  Just datePublished ->
    blogPostingLd
      { "@context": "https://schema.org"
      , "@type": "BlogPosting"
      , headline: meta.title
      , name: meta.title
      , description: meta.description
      , url: canonical
      , mainEntityOfPage: { "@type": "WebPage", "@id": canonical }
      , author: person
      , image: imageOf meta
      , datePublished
      }
