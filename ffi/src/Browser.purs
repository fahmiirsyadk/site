module Site.Ffi.Browser where

import Prelude

import Data.Function.Uncurried (Fn2)
import Data.Nullable (Nullable)
import Effect (Effect)
import EffectTS (Promise)
import Foreign (Foreign)

foreign import matchesMedia :: String -> Effect Boolean

foreign import toggleRootClass :: Fn2 String Boolean (Effect Unit)

foreign import scrollToTop :: String -> Effect Unit

foreign import revealElement :: String -> Effect Unit

foreign import writeClipboard :: String -> Effect (Promise Unit)

foreign import fetchJson :: String -> Effect (Promise Foreign)
