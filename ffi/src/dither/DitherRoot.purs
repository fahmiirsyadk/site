module Site.Ffi.DitherRoot where

import Prelude

import Data.Nullable (Nullable)
import Effect (Effect)
import EffectTS (Eff, Promise)
import EffectTS.Scope (Scoped)
import Site.Ffi.Dom (Canvas, Image)
import Web.DOM.Element (Element)

type Ink = { red :: Number, green :: Number, blue :: Number }

type DitherGrid = { columns :: Int, rows :: Int, cssWidth :: Int, cssHeight :: Int }

type SourceSize = { width :: Number, height :: Number }

type Crop = { x :: Number, y :: Number, width :: Number, height :: Number }

foreign import data Texture :: Type

foreign import data Bitmap :: Type

foreign import data Context2D :: Type

type Frame =
  { grid :: DitherGrid
  , texture :: Texture
  , time :: Number
  , reveal :: Number
  , ink :: Ink
  }

type Renderer =
  { isLost :: Effect Boolean
  , createTexture :: Effect (Nullable Texture)
  , deleteTexture :: Texture -> Effect Unit
  , upload :: Texture -> Bitmap -> Effect Unit
  , draw :: Context2D -> Frame -> Effect Unit
  }

type DitherUnavailable = { reason :: String }

foreign import ditheredCanvasSelector :: String

foreign import ditheredSourceSelector :: String

foreign import fallbackAttribute :: String

foreign import initializedAttribute :: String

foreign import inkProperty :: String

foreign import readyAttribute :: String

foreign import reducedMotionQuery :: String

foreign import acquireDitherRenderer :: forall e r. Eff ( "DitherUnavailable" :: DitherUnavailable ) (Scoped r) Renderer

foreign import removeAttribute :: String -> Element -> Effect Unit

foreign import computedProperty :: String -> Element -> Effect String

foreign import findCanvas :: String -> Element -> Effect (Nullable Canvas)

foreign import findImage :: String -> Element -> Effect (Nullable Image)

foreign import context2d :: Canvas -> Effect (Nullable Context2D)

foreign import imageNaturalSize :: Image -> Effect SourceSize

foreign import imageReady :: Image -> Effect Boolean

foreign import imageFailed :: Image -> Effect Boolean

foreign import createBitmap :: Image -> Crop -> DitherGrid -> Effect (Promise Bitmap)

foreign import closeBitmap :: Bitmap -> Effect Unit
