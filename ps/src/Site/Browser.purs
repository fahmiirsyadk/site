module Site.Browser
  ( afterPaint
  , matchesMedia
  , storageItem
  , setStorageItem
  , toggleRootClass
  , locationHash
  , scrollToTop
  , revealElement
  , writeClipboard
  , fetchJson
  , attemptOr
  , promiseOutcome
  ) where

import Prelude

import Data.Function.Uncurried (Fn2)
import Data.Nullable (Nullable)
import Effect (Effect)
import EffectTS (Eff, Promise, catchAll, trySync, tryPromise)
import Foreign (Foreign)

foreign import afterPaint :: forall e r. Eff e r Unit

foreign import matchesMedia :: String -> Effect Boolean

foreign import storageItem :: String -> Effect (Nullable String)

foreign import setStorageItem :: Fn2 String String (Effect Unit)

foreign import toggleRootClass :: Fn2 String Boolean (Effect Unit)

foreign import locationHash :: Effect String

foreign import scrollToTop :: String -> Effect Unit

foreign import revealElement :: String -> Effect Unit

foreign import writeClipboard :: String -> Effect (Promise Unit)

foreign import fetchJson :: String -> Effect (Promise Foreign)

attemptOr :: forall e r a. a -> Effect a -> Eff e r a
attemptOr fallback effect =
  (trySync @"Thrown" (\_ -> {}) effect :: Eff ( "Thrown" :: {} ) r a)
    # catchAll (\_ -> pure fallback)

promiseOutcome :: forall e r a b. (a -> b) -> b -> Effect (Promise a) -> Eff e r b
promiseOutcome onSuccess onFailure promise =
  map onSuccess (tryPromise @"Rejected" (\_ -> {}) promise :: Eff ( "Rejected" :: {} ) r a)
    # catchAll (\_ -> pure onFailure)
