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
import Site.Dom (afterPaint)
import Site.Browser (attemptOr, matchesMedia, scrollToTop, setStorageItem, storageItem, toggleRootClass)
import Site.Theme (Theme, themeOf)

foreign import contentScrollSelector :: String

foreign import darkClassName :: String

foreign import prefersDarkQuery :: String

foreign import reducedMotionQuery :: String

foreign import routeLeaveMilliseconds :: Number

foreign import themeStorageKey :: String

type NavigationMessage route = TaggedUnion
  ( "CompletedWaitBeforeNavigation" :: { route :: route, revision :: Int } )

type ThemeMessage = TaggedUnion ( "CompletedBootTheme" :: { theme :: Theme } )

waitBeforeNavigation :: forall route. Fn2 route Int (Eff () () (NavigationMessage route))
waitBeforeNavigation = mkFn2 \route revision -> do
  reduced <- attemptOr false (matchesMedia reducedMotionQuery)
  unless reduced (sleep routeLeaveMilliseconds)
  pure (tagged @"CompletedWaitBeforeNavigation" { route, revision })

resetContentScroll :: Eff () () Unit
resetContentScroll = afterPaint *> liftEffect (scrollToTop contentScrollSelector)

bootTheme :: Eff () () ThemeMessage
bootTheme = do
  stored <- attemptOr null (storageItem themeStorageKey)
  theme <- case themeOf =<< toMaybe stored of
    Just theme -> pure theme
    Nothing -> do
      dark <- attemptOr false (matchesMedia prefersDarkQuery)
      pure (if dark then literal @"dark" else literal @"light")
  pure (tagged @"CompletedBootTheme" { theme })

applyTheme :: Theme -> Eff () () Unit
applyTheme theme = do
  liftEffect (runFn2 toggleRootClass darkClassName (theme == literal @"dark"))
  attemptOr unit (runFn2 setStorageItem themeStorageKey (literalLabel theme))
