module Site.Ffi.HollowMark where

import Prelude

import Data.Nullable (Nullable)
import Effect (Effect)
import EffectTS (Eff)
import EffectTS.Option (Option) as Opt
import EffectTS.Scope (Scoped)
import Site.Ffi.Dom (Canvas, Image)
import Web.Event.Event (Event)

type HollowUniforms =
  { angle :: Number
  , cubeAngle :: Number
  , aspect :: Number
  , time :: Number
  , labHover :: Number
  , intro :: Number
  }

type RasterLayout = { canvasWidth :: Number, canvasHeight :: Number }

foreign import data GL :: Type

foreign import data Vertices :: Type

foreign import data Bytes :: Type

type Renderer =
  { isLost :: Effect Boolean
  , resize :: RasterLayout -> Effect Unit
  , uploadMoon :: Image -> Effect Unit
  , draw :: HollowUniforms -> Effect Unit
  }

type HollowUnavailable = { reason :: String }

foreign import hollowMarkClass :: String

foreign import hollowMeshPath :: String

foreign import labInteractionKey :: String

foreign import labInteractionHovered :: String

foreign import acquireHollowContext :: forall e r. Canvas -> Eff ( "HollowUnavailable" :: HollowUnavailable | e ) (Scoped r) GL

foreign import acquireHollowRenderer :: forall e r. GL -> Vertices -> Eff ( "HollowUnavailable" :: HollowUnavailable | e ) (Scoped r) Renderer

foreign import decodeHollowMesh :: Bytes -> Opt.Option Vertices

foreign import fetchBytes :: forall e r. String -> Eff ( "FetchFailed" :: {} | e ) r Bytes

foreign import createImage :: String -> Effect Image

foreign import clearImageSource :: Image -> Effect Unit

foreign import isImageLoaded :: Image -> Effect Boolean

foreign import isContextLost :: GL -> Effect Boolean

foreign import pointerOf :: Event -> Nullable { pointerId :: Int, clientX :: Number }

foreign import capturePointer :: Int -> Canvas -> Effect Unit

foreign import setCanvasSize :: RasterLayout -> Canvas -> Effect Unit
