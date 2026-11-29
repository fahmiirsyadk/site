module Site.Ffi.SeaFooter where

import Prelude

import Data.Nullable (Nullable)
import Effect (Effect)
import EffectTS (Eff)
import EffectTS.Scope (Scoped)
import Site.Ffi.Dom (Canvas)
import Web.Event.Event (Event)
import Web.DOM.Element (Element)

type Point = { x :: Number, y :: Number }

type RenderLayout =
  { canvasWidth :: Number
  , canvasHeight :: Number
  , pixelRatio :: Number
  , sceneWidth :: Number
  , sceneHeight :: Number
  }

type SeaUniforms =
  { time :: Number
  , resolution :: Point
  , cube :: Point
  , velocity :: Point
  , dark :: Number
  , intro :: Number
  , labHover :: Number
  }

foreign import data GL :: Type

type SeaUnavailable = { reason :: String }

type Renderer =
  { isLost :: Effect Boolean
  , resize :: RenderLayout -> Effect Unit
  , draw :: RenderLayout -> SeaUniforms -> Effect Unit
  }

foreign import darkClassName :: String

foreign import acquireSeaContext :: forall e r. Canvas -> Eff ( "SeaUnavailable" :: SeaUnavailable | e ) (Scoped r) GL

foreign import acquireSeaRenderer :: forall e r. GL -> Eff ( "SeaUnavailable" :: SeaUnavailable | e ) (Scoped r) Renderer

foreign import isContextLost :: GL -> Effect Boolean

foreign import hasRootClass :: String -> Effect Boolean

foreign import parentElementImpl :: Element -> Effect (Nullable Element)

foreign import pointerOf :: Event -> Nullable { pointerId :: Int, clientX :: Number, clientY :: Number }

foreign import capturePointer :: Int -> Element -> Effect Unit

foreign import setCanvasSize :: RenderLayout -> Canvas -> Effect Unit
