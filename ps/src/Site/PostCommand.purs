module Site.PostCommand
  ( LoadMessage
  , FragmentMessage
  , CopyMessage
  , ResetMessage
  , loadPostPromise
  , fragmentOf
  , loadPost
  , readFragment
  , scrollToFragment
  , copyLink
  , waitBeforeCopyReset
  ) where

import Prelude

import Data.Function.Uncurried (Fn2, mkFn2)
import Data.Maybe (fromMaybe)
import Data.Nullable (Nullable, notNull, null)
import Data.String.CodeUnits as CodeUnits
import Effect (Effect)
import Effect.Class (liftEffect)
import EffectTS (Eff, Promise, sleep)
import EffectTS.TaggedUnion (TaggedUnion, tagged)
import JSURI (decodeURIComponent)
import Site.Dom (afterPaint)
import Site.Browser (locationHash, promiseOutcome, revealElement, writeClipboard)

foreign import loadPostPromise :: String -> Effect (Promise Unit)

type LoadMessage = TaggedUnion ( "SucceededLoadPost" :: {}, "FailedLoadPost" :: {} )

type FragmentMessage = TaggedUnion ( "CompletedReadFragment" :: { fragment :: Nullable String } )

type CopyMessage = TaggedUnion
  ( "SucceededCopyLink" :: { revision :: Int }
  , "FailedCopyLink" :: { revision :: Int }
  )

type ResetMessage = TaggedUnion ( "CompletedWaitBeforeCopyReset" :: { revision :: Int } )

copyResetMilliseconds :: Number
copyResetMilliseconds = 2000.0

loadPost :: String -> Eff () () LoadMessage
loadPost slug =
  promiseOutcome (\_ -> tagged @"SucceededLoadPost" {}) (tagged @"FailedLoadPost" {})
    (loadPostPromise slug)

fragmentOf :: String -> Nullable String
fragmentOf hash =
  let
    raw = CodeUnits.drop 1 hash
    id = fromMaybe raw (decodeURIComponent raw)
  in
    if id == "" then null else notNull id

readFragment :: Eff () () FragmentMessage
readFragment = do
  hash <- liftEffect locationHash
  pure (tagged @"CompletedReadFragment" { fragment: fragmentOf hash })

scrollToFragment :: String -> Eff () () Unit
scrollToFragment id = afterPaint *> liftEffect (revealElement id)

copyLink :: Fn2 String Int (Eff () () CopyMessage)
copyLink = mkFn2 \url revision ->
  promiseOutcome (\_ -> tagged @"SucceededCopyLink" { revision })
    (tagged @"FailedCopyLink" { revision })
    (writeClipboard url)

waitBeforeCopyReset :: Int -> Eff () () ResetMessage
waitBeforeCopyReset revision =
  sleep copyResetMilliseconds $> tagged @"CompletedWaitBeforeCopyReset" { revision }
