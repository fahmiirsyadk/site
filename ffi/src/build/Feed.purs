module Site.Ffi.Feed where

import Data.Function.Uncurried (Fn2)
import Site.Ffi.Post (Section, Summary)

foreign import feedPath :: String

foreign import siteDescription :: String

foreign import siteName :: String

foreign import siteUrl :: String

foreign import sitemapPath :: String

foreign import postCanonical :: Fn2 Section String String

foreign import siteCanonicals :: Array Summary -> Array String

foreign import feedDate :: Fn2 String String String
