module Site.Ffi.ReadingBrowser where

import Prelude

import Data.Nullable (Nullable)
import Effect (Effect)
import Site.Ffi.Dom (Target)
import Web.Event.Event (Event)
import Web.DOM.Element (Element)

type HeadingGeometry = { id :: String, level :: Int, top :: Number }

type Geometry =
  { scrollTop :: Number
  , scrollHeight :: Number
  , clientHeight :: Number
  , rootTop :: Number
  , headings :: Array HeadingGeometry
  }

foreign import contentScrollSelector :: String

foreign import closestImpl :: String -> Element -> Effect (Nullable Element)

foreign import descendantImpl :: String -> Element -> Effect (Nullable Element)

foreign import scrollTopOf :: Element -> Effect Number

foreign import scrollRangeOf :: Element -> Effect Number

foreign import measureGeometry :: Element -> Element -> Effect Geometry

foreign import scrollElementTo :: Element -> Number -> Boolean -> Effect Unit

foreign import targetContains :: Element -> Event -> Boolean

foreign import containsTarget :: Element -> Event -> Boolean

foreign import windowTarget :: Target
