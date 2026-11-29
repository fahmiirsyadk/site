module Site.Ffi.Dom where

import Prelude

import Data.Nullable (Nullable)
import Effect (Effect)
import Web.DOM.Element (Element)
import Web.DOM.Node (Node)
import Web.Event.Event (Event)
import Web.Event.EventTarget (EventTarget)
import Web.HTML.HTMLCanvasElement (HTMLCanvasElement)
import Web.HTML.HTMLImageElement (HTMLImageElement)

type Canvas = HTMLCanvasElement

type Image = HTMLImageElement

type Target = EventTarget

type Size = { width :: Number, height :: Number }

foreign import documentElement :: Effect Element

foreign import documentTarget :: Target

foreign import isConnected :: Node -> Effect Boolean

foreign import now :: Effect Number

foreign import devicePixelRatio :: Effect Number

foreign import isDocumentVisible :: Effect Boolean

foreign import boundingSize :: Element -> Effect Size

foreign import querySelectorImpl :: String -> Effect (Nullable Element)

foreign import requestFrame :: (Number -> Effect Unit) -> Effect Int

foreign import cancelFrame :: Int -> Effect Unit

foreign import requestIdle :: Number -> Effect Unit -> Effect (Effect Unit)

foreign import addListener :: Target -> String -> { capture :: Boolean, passive :: Boolean } -> (Event -> Effect Unit) -> Effect (Effect Unit)

foreign import observeResizeImpl :: Element -> Effect Unit -> Effect (Effect Unit)

foreign import observeAttributesImpl :: Element -> Array String -> Effect Unit -> Effect (Effect Unit)

foreign import observeIntersectionImpl :: Element -> String -> (Array Boolean -> Effect Unit) -> Effect (Effect Unit)
