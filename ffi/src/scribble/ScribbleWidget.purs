module Site.Ffi.ScribbleWidget where

import Prelude

import Data.Nullable (Nullable)
import Effect (Effect)
import Web.DOM.Element (Element)

type ScribbleKeyframe = { strokeDashoffset :: String, offset :: Number }

foreign import data Path :: Type

foreign import findPathImpl :: String -> Element -> Effect (Nullable Path)

foreign import setPathData :: String -> Path -> Effect Unit

foreign import pathLengthOf :: Path -> Effect Number

foreign import revealPath :: String -> String -> Path -> Effect Unit

foreign import animatePath :: Path -> Array ScribbleKeyframe -> Number -> String -> Effect Unit -> Effect (Effect Unit)

foreign import randomBelow :: Int -> Effect Int
