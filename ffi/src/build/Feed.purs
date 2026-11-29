module Site.Ffi.Feed where

import Data.Function.Uncurried (Fn2)

foreign import feedDate :: Fn2 String String String
