module Site.Browser
  ( attemptOr
  , promiseOutcome
  ) where

import Prelude

import Effect (Effect)
import EffectTS (Eff, Promise, catchAll, trySync, tryPromise)

attemptOr :: forall e r a. a -> Effect a -> Eff e r a
attemptOr fallback effect =
  (trySync @"Thrown" (\_ -> {}) effect :: Eff ( "Thrown" :: {} ) r a)
    # catchAll (\_ -> pure fallback)

promiseOutcome :: forall e r a b. (a -> b) -> b -> Effect (Promise a) -> Eff e r b
promiseOutcome onSuccess onFailure promise =
  map onSuccess (tryPromise @"Rejected" (\_ -> {}) promise :: Eff ( "Rejected" :: {} ) r a)
    # catchAll (\_ -> pure onFailure)
