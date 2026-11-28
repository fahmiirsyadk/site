-- | Akses browser yang dipakai Command bodies: frame paint, media query, storage, scroll,
-- | clipboard, `fetch`. Implementasinya di `Browser.ffi.ts` (diperiksa check-ffi); logika
-- | apa yang dikerjakan dan kapan ada di modul `Site.*Command`.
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

-- | Selesai setelah browser menggambar frame berikutnya (`afterPaint` dari `src/paint.ts`).
foreign import afterPaint :: forall e r. Eff e r Unit

-- | `window.matchMedia(query).matches`; melempar bila `matchMedia` tidak ada.
foreign import matchesMedia :: String -> Effect Boolean

-- | `localStorage.getItem`; melempar bila storage diblokir.
foreign import storageItem :: String -> Effect (Nullable String)

-- | `localStorage.setItem`; melempar bila storage diblokir atau penuh.
foreign import setStorageItem :: Fn2 String String (Effect Unit)

-- | `document.documentElement.classList.toggle(name, on)`.
foreign import toggleRootClass :: Fn2 String Boolean (Effect Unit)

-- | `window.location.hash`, termasuk `#`-nya.
foreign import locationHash :: Effect String

-- | Scroll elemen pertama yang cocok dengan selector ke atas, tanpa animasi.
foreign import scrollToTop :: String -> Effect Unit

-- | Scroll elemen ber-id itu ke awal viewport lalu fokuskan tanpa scroll lagi.
foreign import revealElement :: String -> Effect Unit

-- | `navigator.clipboard.writeText`.
foreign import writeClipboard :: String -> Effect (Promise Unit)

-- | `fetch(url)` lalu `response.json()`; ditolak untuk status yang bukan 2xx.
foreign import fetchJson :: String -> Effect (Promise Foreign)

-- | Jalankan `Effect` yang bisa melempar; bila melempar, hasilnya `fallback`.
attemptOr :: forall e r a. a -> Effect a -> Eff e r a
attemptOr fallback effect =
  (trySync @"Thrown" (\_ -> {}) effect :: Eff ( "Thrown" :: {} ) r a)
    # catchAll (\_ -> pure fallback)

-- | Hasil Promise sebagai nilai: `onSuccess` bila terpenuhi, `onFailure` bila ditolak.
promiseOutcome :: forall e r a b. (a -> b) -> b -> Effect (Promise a) -> Eff e r b
promiseOutcome onSuccess onFailure promise =
  map onSuccess (tryPromise @"Rejected" (\_ -> {}) promise :: Eff ( "Rejected" :: {} ) r a)
    # catchAll (\_ -> pure onFailure)
