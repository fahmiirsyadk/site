module Site.Ffi.Feed where

import Data.Function.Uncurried (Fn2)

foreign import feedPath :: String

foreign import siteDescription :: String

foreign import siteName :: String

foreign import siteUrl :: String

foreign import sitemapPath :: String

foreign import feedDate :: Fn2 String String String
