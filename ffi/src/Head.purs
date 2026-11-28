module Site.Ffi.Head where

import Site.Ffi.Meta (JsonLd)

foreign import data HeadEntry :: Type

foreign import githubProfileUrl :: String

foreign import siteName :: String

foreign import title :: String -> HeadEntry

foreign import lang :: String -> HeadEntry

foreign import canonicalLink :: String -> HeadEntry

foreign import namedMeta :: String -> String -> HeadEntry

foreign import propertyMeta :: String -> String -> HeadEntry

foreign import jsonLd :: JsonLd -> HeadEntry
