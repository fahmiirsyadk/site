module Site.Ffi.Meta where

import Unsafe.Coerce (unsafeCoerce)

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

imageUrlLd :: String -> ImageLd
imageUrlLd = unsafeCoerce

imageObjectLd :: ImageObject -> ImageLd
imageObjectLd = unsafeCoerce
