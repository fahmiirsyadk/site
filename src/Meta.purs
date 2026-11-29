module Site.Meta
  ( ImageDetails
  , PageType
  , Meta
  , homeMeta
  , sectionMeta
  , postMeta
  , notFoundMeta
  , jsonLdOf
  ) where

import Prelude

import Data.Function.Uncurried (runFn2)
import Data.Int (toNumber)
import Data.Maybe (Maybe(..))
import Data.Unit (Unit)
import EffectTS.Literal (Literal, literal, literalLabel)
import EffectTS.Option (Option, none, some, toMaybe)
import Site.Config (defaultSocialImage, githubDisplayName, githubProfileUrl, siteDescription, siteName, siteUrl, socialCardHeight, socialCardMime, socialCardWidth)
import Site.Post (firstPresent, socialCardAlt, socialCardPath)
import Site.Ffi.Post (Section, Summary)
import EffectUI.Head (JsonLd, toJsonLd)
import Site.Ffi.Meta (BlogPosting, ImageLd, ImageObject, Person, WebSite, imageObjectLd, imageUrlLd)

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
  some { width: toNumber socialCardWidth, height: toNumber socialCardHeight, mime: socialCardMime, alt }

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

webSiteLd :: WebSite -> JsonLd
webSiteLd = toJsonLd

blogPostingLd :: BlogPosting -> JsonLd
blogPostingLd = toJsonLd

jsonLdOf :: String -> Meta -> JsonLd
jsonLdOf canonical meta = case toMaybe meta.publishedAt of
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
