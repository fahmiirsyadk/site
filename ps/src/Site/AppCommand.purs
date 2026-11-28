-- | Command bodies `App`: jeda sebelum navigasi, scroll ke atas, dan tema.
-- |
-- | Dipakai dari `src/App.ts`, yang membungkusnya dengan `Command.make`. Konstanta dari
-- | `src/config.ts` dan `src/dither/contract.ts` (lihat `AppCommand.js`).
module Site.AppCommand
  ( NavigationMessage
  , ThemeMessage
  , contentScrollSelector
  , darkClassName
  , prefersDarkQuery
  , reducedMotionQuery
  , routeLeaveMilliseconds
  , themeStorageKey
  , waitBeforeNavigation
  , resetContentScroll
  , bootTheme
  , applyTheme
  ) where

import Prelude

import Data.Function.Uncurried (Fn2, mkFn2, runFn2)
import Data.Maybe (Maybe(..))
import Data.Nullable (null, toMaybe)
import Effect.Class (liftEffect)
import EffectTS (Eff, sleep)
import EffectTS.Literal (literal, literalLabel)
import EffectTS.TaggedUnion (TaggedUnion, tagged)
import Site.Browser (afterPaint, attemptOr, matchesMedia, scrollToTop, setStorageItem, storageItem, toggleRootClass)
import Site.Theme (Theme, themeOf)

foreign import contentScrollSelector :: String

foreign import darkClassName :: String

foreign import prefersDarkQuery :: String

foreign import reducedMotionQuery :: String

foreign import routeLeaveMilliseconds :: Number

foreign import themeStorageKey :: String

-- | `route` adalah `AppRoute` TS; di sini hanya diteruskan, jadi dibiarkan generik.
type NavigationMessage route = TaggedUnion
  ( "CompletedWaitBeforeNavigation" :: { route :: route, revision :: Int } )

type ThemeMessage = TaggedUnion ( "CompletedBootTheme" :: { theme :: Theme } )

-- | Tunggu fade keluar halaman selesai, kecuali pembaca meminta gerak dikurangi.
waitBeforeNavigation :: forall route. Fn2 route Int (Eff () () (NavigationMessage route))
waitBeforeNavigation = mkFn2 \route revision -> do
  reduced <- attemptOr false (matchesMedia reducedMotionQuery)
  unless reduced (sleep routeLeaveMilliseconds)
  pure (tagged @"CompletedWaitBeforeNavigation" { route, revision })

-- | Halaman di-scroll di `#content-scroll`, bukan di window, jadi kembali ke atas setelah
-- | link diikuti dikerjakan di sini. Hash ditangani BrowserRouter.
resetContentScroll :: Eff () () Unit
resetContentScroll = afterPaint *> liftEffect (scrollToTop contentScrollSelector)

-- | Tema tersimpan bila valid, kalau tidak, ikut preferensi sistem.
bootTheme :: Eff () () ThemeMessage
bootTheme = do
  stored <- attemptOr null (storageItem themeStorageKey)
  theme <- case themeOf =<< toMaybe stored of
    Just theme -> pure theme
    Nothing -> do
      dark <- attemptOr false (matchesMedia prefersDarkQuery)
      pure (if dark then literal @"dark" else literal @"light")
  pure (tagged @"CompletedBootTheme" { theme })

-- | Pasang class gelap di `<html>` lalu simpan pilihannya; storage yang diblokir diabaikan.
applyTheme :: Theme -> Eff () () Unit
applyTheme theme = do
  liftEffect (runFn2 toggleRootClass darkClassName (theme == literal @"dark"))
  attemptOr unit (runFn2 setStorageItem themeStorageKey (literalLabel theme))
