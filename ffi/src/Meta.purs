module Site.Ffi.Meta where

foreign import defaultSocialImage :: String

foreign import githubDisplayName :: String

foreign import githubProfileUrl :: String

foreign import siteDescription :: String

foreign import siteName :: String

foreign import siteUrl :: String

foreign import socialCardHeight :: Number

foreign import socialCardMime :: String

foreign import socialCardWidth :: Number

foreign import data JsonLd :: Type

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

foreign import webSiteLd :: WebSite -> JsonLd

foreign import blogPostingLd :: BlogPosting -> JsonLd

foreign import imageUrlLd :: String -> ImageLd

foreign import imageObjectLd :: ImageObject -> ImageLd
