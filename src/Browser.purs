module Site.Browser
  ( attemptOr
  , promiseOutcome
  , storageItem
  , setStorageItem
  , locationHash
  ) where

import Prelude

import Data.Maybe (Maybe)
import Effect (Effect)
import EffectTS (Eff, Promise, catchAll, trySync, tryPromise)
import Web.HTML (window)
import Web.HTML.Location (hash)
import Web.HTML.Window (localStorage, location)
import Web.Storage.Storage (getItem, setItem)

attemptOr :: forall e r a. a -> Effect a -> Eff e r a
attemptOr fallback effect =
  (trySync @"Thrown" (\_ -> {}) effect :: Eff ( "Thrown" :: {} ) r a)
    # catchAll (\_ -> pure fallback)

promiseOutcome :: forall e r a b. (a -> b) -> b -> Effect (Promise a) -> Eff e r b
promiseOutcome onSuccess onFailure promise =
  map onSuccess (tryPromise @"Rejected" (\_ -> {}) promise :: Eff ( "Rejected" :: {} ) r a)
    # catchAll (\_ -> pure onFailure)

storageItem :: String -> Effect (Maybe String)
storageItem key = window >>= localStorage >>= getItem key

setStorageItem :: String -> String -> Effect Unit
setStorageItem key value = window >>= localStorage >>= setItem key value

locationHash :: Effect String
locationHash = window >>= location >>= hash
