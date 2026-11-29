module Site.Ffi.ReadingBrowser where

import Prelude

import Effect (Effect)
import Web.DOM.Element (Element)

type HeadingGeometry = { id :: String, level :: Int, top :: Number }

type Geometry =
  { scrollTop :: Number
  , scrollHeight :: Number
  , clientHeight :: Number
  , rootTop :: Number
  , headings :: Array HeadingGeometry
  }

foreign import scrollElementTo :: Element -> Number -> Boolean -> Effect Unit

