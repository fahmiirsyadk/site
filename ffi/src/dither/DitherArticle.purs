module Site.Ffi.DitherArticle where

import Prelude

import Data.Nullable (Nullable)
import Effect (Effect)
import Web.DOM.Element (Element)

type Entry = { target :: Element, isIntersecting :: Boolean }

type Observer = { observe :: Element -> Effect Unit, unobserve :: Element -> Effect Unit, disconnect :: Effect Unit }

type SubtreeObserver = { observe :: Element -> Effect Unit, disconnect :: Effect Unit }

foreign import ditheredImageSelector :: String

foreign import contentScrollSelector :: String

foreign import sameElement :: Element -> Element -> Boolean

foreign import queryAllWithin :: String -> Element -> Effect (Array Element)

foreign import newVisibilityObserver :: (Array Entry -> Effect Unit) -> Effect Observer

foreign import newReachObserver :: Nullable Element -> String -> (Array Entry -> Effect Unit) -> Effect Observer

foreign import newSubtreeObserver :: Effect Unit -> Effect SubtreeObserver

foreign import setTimer :: Number -> Effect Unit -> Effect Number

foreign import clearTimer :: Number -> Effect Unit
