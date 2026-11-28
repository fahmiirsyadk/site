module Site.Ffi.Dom where

import Prelude

import Data.Nullable (Nullable)
import Effect (Effect)

foreign import data Node :: Type

foreign import data Element :: Type

foreign import data Canvas :: Type

foreign import data Image :: Type

foreign import data Target :: Type

foreign import data Event :: Type

type Size = { width :: Number, height :: Number }

foreign import elementNode :: Element -> Node

foreign import elementTarget :: Element -> Target

foreign import canvasElement :: Canvas -> Element

foreign import imageTarget :: Image -> Target

foreign import documentElement :: Effect Element

foreign import documentTarget :: Target

foreign import toCanvasImpl :: Element -> Nullable Canvas

foreign import isConnected :: Node -> Effect Boolean

foreign import now :: Effect Number

foreign import devicePixelRatio :: Effect Number

foreign import isDocumentVisible :: Effect Boolean

foreign import boundingSize :: Element -> Effect Size

foreign import attributeImpl :: String -> Element -> Effect (Nullable String)

foreign import setAttribute :: String -> String -> Element -> Effect Unit

foreign import querySelectorImpl :: String -> Effect (Nullable Element)

foreign import preventDefault :: Event -> Effect Unit

foreign import requestFrame :: (Number -> Effect Unit) -> Effect Int

foreign import cancelFrame :: Int -> Effect Unit

foreign import requestIdle :: Number -> Effect Unit -> Effect (Effect Unit)

foreign import addListener :: Target -> String -> { capture :: Boolean, passive :: Boolean } -> (Event -> Effect Unit) -> Effect (Effect Unit)

foreign import observeResizeImpl :: Element -> Effect Unit -> Effect (Effect Unit)

foreign import observeAttributesImpl :: Element -> Array String -> Effect Unit -> Effect (Effect Unit)

foreign import observeIntersectionImpl :: Element -> String -> (Array Boolean -> Effect Unit) -> Effect (Effect Unit)
