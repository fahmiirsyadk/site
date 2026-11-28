-- | Command bodies `PostPage`: memuat artikel, membaca dan menuju fragment, menyalin link.
-- |
-- | Dipakai dari `src/pages/PostPage.ts`, yang membungkusnya dengan `Command.make`.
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
import Site.Browser (afterPaint, locationHash, promiseOutcome, revealElement, writeClipboard)

-- | `loadPost` dari `src/content.ts` (lihat `PostCommand.ffi.ts`).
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

-- | Id dari `location.hash`: tanpa `#`, di-decode bila bisa (yang rusak dipakai apa
-- | adanya), dan `null` bila kosong.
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

-- | Tanda "copied" kembali seperti semula setelah dua detik.
waitBeforeCopyReset :: Int -> Eff () () ResetMessage
waitBeforeCopyReset revision =
  sleep copyResetMilliseconds $> tagged @"CompletedWaitBeforeCopyReset" { revision }
