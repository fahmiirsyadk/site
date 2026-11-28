module Site.Ffi.PostCommand where

import Prelude

import Effect (Effect)
import EffectTS (Promise)

foreign import loadPostPromise :: String -> Effect (Promise Unit)
