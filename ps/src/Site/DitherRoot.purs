module Site.DitherRoot
  ( Texture
  , Bitmap
  , Context2D
  , Frame
  , Renderer
  , DitheredRoot
  , DitherUnavailable
  , ditheredCanvasSelector
  , ditheredSourceSelector
  , fallbackAttribute
  , initializedAttribute
  , inkProperty
  , readyAttribute
  , reducedMotionQuery
  , acquireDitherRenderer
  , acquireDitheredRoot
  , documentElement
  , removeAttribute
  , computedProperty
  , findCanvas
  , findImage
  , context2d
  , imageNaturalSize
  , imageReady
  , imageFailed
  , createBitmap
  , closeBitmap
  ) where

import Prelude

import Data.Foldable (for_)
import Data.Function.Uncurried (runFn2, runFn3)
import Data.Maybe (Maybe(..), fromMaybe, isJust, isNothing)
import Data.Nullable (Nullable, toMaybe)
import Data.Number (infinity)
import Data.Traversable (traverse)
import Effect (Effect)
import Effect.Class (liftEffect)
import Effect.Ref (Ref)
import Effect.Ref as Ref
import EffectTS (Eff, Promise, optional, tryPromise, trySync)
import EffectTS.Option as Opt
import EffectTS.Scope (Scoped, acquireRelease, fiberRunner, scoped)
import Site.Browser (matchesMedia)
import Site.Dither.Layout (Crop, DitherGrid, Ink, SourceSize, coverCrop, ditherGrid, inkFromProperty, isSameGrid, revealProgress, shouldDrawFrame)
import Site.Dom (Canvas, Element, FrameLoop, Image, acquireFrameLoop, attribute, boundingSize, devicePixelRatio, imageTarget, listen, observeAttributes, observeResize, setAttribute)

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

type DitheredRoot = { setVisible :: Boolean -> Effect Unit }

type DitherUnavailable = { reason :: String }

type RootState =
  { maybeGrid :: Maybe DitherGrid
  , maybeUploadedGrid :: Maybe DitherGrid
  , maybeRevealStart :: Maybe Number
  , maybeLastFrame :: Maybe Number
  , isForced :: Boolean
  , ink :: Ink
  , hasFailed :: Boolean
  }

type Surface =
  { element :: Element
  , image :: Image
  , target :: Context2D
  , renderer :: Renderer
  , texture :: Texture
  , reduceMotion :: Boolean
  , state :: Ref RootState
  }

type Ctx =
  { surface :: Surface
  , loop :: FrameLoop
  , run :: Eff () () Unit -> Effect Unit
  }

foreign import ditheredCanvasSelector :: String

foreign import ditheredSourceSelector :: String

foreign import fallbackAttribute :: String

foreign import initializedAttribute :: String

foreign import inkProperty :: String

foreign import readyAttribute :: String

foreign import reducedMotionQuery :: String

foreign import acquireDitherRenderer :: forall e r. Eff ( "DitherUnavailable" :: DitherUnavailable ) (Scoped r) Renderer

foreign import documentElement :: Element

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

inertRoot :: DitheredRoot
inertRoot = { setVisible: \_ -> pure unit }

acquireMarker :: forall e r. Element -> Eff e (Scoped r) Unit
acquireMarker element = acquireRelease (liftEffect (setAttribute initializedAttribute "true" element)) \_ -> liftEffect do
  removeAttribute initializedAttribute element
  removeAttribute readyAttribute element
  removeAttribute fallbackAttribute element

showSource :: Element -> Effect Unit
showSource element = do
  removeAttribute readyAttribute element
  setAttribute fallbackAttribute "true" element

showCanvas :: Element -> Effect Unit
showCanvas element = do
  fallback <- attribute fallbackAttribute element
  when (isJust fallback) (removeAttribute fallbackAttribute element)
  ready <- attribute readyAttribute element
  when (isNothing ready) (setAttribute readyAttribute "true" element)

measureGrid :: Element -> Effect (Maybe DitherGrid)
measureGrid element = do
  size <- boundingSize element
  ratio <- devicePixelRatio
  pure
    if 0.0 < size.width && 0.0 < size.height then Just (ditherGrid { width: size.width, height: size.height, devicePixelRatio: ratio })
    else Nothing

readInk :: Element -> Effect Ink
readInk element = inkFromProperty <$> computedProperty inkProperty element

sameMaybeGrid :: Maybe DitherGrid -> Maybe DitherGrid -> Boolean
sameMaybeGrid left right = case left, right of
  Nothing, Nothing -> true
  Just a, Just b -> runFn2 isSameGrid a b
  _, _ -> false

initialRootState :: Ink -> RootState
initialRootState ink =
  { maybeGrid: Nothing
  , maybeUploadedGrid: Nothing
  , maybeRevealStart: Nothing
  , maybeLastFrame: Nothing
  , isForced: false
  , ink
  , hasFailed: false
  }

startReveal :: Number -> RootState -> RootState
startReveal timestamp state =
  if isJust state.maybeUploadedGrid && isNothing state.maybeRevealStart then state { maybeRevealStart = Just timestamp }
  else state

firstGrid :: RootState -> Maybe DitherGrid
firstGrid state = case state.maybeUploadedGrid of
  Just grid -> Just grid
  Nothing -> state.maybeGrid

failRoot :: Surface -> Effect Unit
failRoot surface = do
  Ref.modify_ (\state -> state { hasFailed = true }) surface.state
  showSource surface.element

draw :: Surface -> DitherGrid -> Number -> Effect Boolean
draw surface grid timestamp = do
  Ref.modify_ (startReveal timestamp) surface.state
  state <- Ref.read surface.state
  let
    reveal =
      if isJust state.maybeUploadedGrid && surface.reduceMotion then 1.0
      else runFn2 revealProgress (Opt.fromMaybe state.maybeRevealStart) timestamp
  surface.renderer.draw surface.target
    { grid
    , texture: surface.texture
    , time: if surface.reduceMotion then 0.0 else timestamp / 1000.0
    , reveal
    , ink: state.ink
    }
  showCanvas surface.element
  Ref.modify_ (\current -> current { maybeLastFrame = Just timestamp, isForced = false }) surface.state
  pure (not surface.reduceMotion)

tick :: Surface -> Number -> Effect Boolean
tick surface timestamp = do
  state <- Ref.read surface.state
  if state.hasFailed then pure false
  else do
    lost <- surface.renderer.isLost
    if lost then do
      showSource surface.element
      pure false
    else do
      let
        previous = fromMaybe (negate infinity) state.maybeLastFrame
        isDue = state.isForced || runFn3 shouldDrawFrame surface.reduceMotion timestamp previous
      case firstGrid state of
        Nothing -> pure false
        Just grid ->
          if isDue then draw surface grid timestamp
          else pure true

redrawNow :: Ctx -> Effect Unit
redrawNow ctx = do
  Ref.modify_ (\state -> state { isForced = true }) ctx.surface.state
  ctx.loop.invalidate

settleUpload :: Ctx -> DitherGrid -> Maybe Unit -> Effect Unit
settleUpload ctx grid result = case result of
  Nothing -> failRoot ctx.surface
  Just _ -> do
    Ref.modify_ (\state -> state { maybeUploadedGrid = Just grid }) ctx.surface.state
    redrawNow ctx

uploadBitmap :: Surface -> DitherGrid -> Eff ( "BitmapFailed" :: {}, "UploadFailed" :: {} ) (Scoped ()) Unit
uploadBitmap surface grid = do
  size <- liftEffect (imageNaturalSize surface.image)
  let crop = runFn2 coverCrop size grid
  bitmap <- acquireRelease (tryPromise @"BitmapFailed" (\_ -> {}) (createBitmap surface.image crop grid)) \released -> liftEffect (closeBitmap released)
  trySync @"UploadFailed" (\_ -> {}) (surface.renderer.upload surface.texture bitmap)

uploadGrid :: Ctx -> DitherGrid -> Eff () () Unit
uploadGrid ctx grid = do
  result <- optional (scoped (uploadBitmap ctx.surface grid))
  liftEffect (settleUpload ctx grid result)

prepare :: Ctx -> Effect Unit
prepare ctx = do
  ready <- imageReady ctx.surface.image
  state <- Ref.read ctx.surface.state
  when ready (for_ state.maybeGrid \grid -> ctx.run (uploadGrid ctx grid))

resize :: Ctx -> Effect Unit
resize ctx = do
  maybeGrid <- measureGrid ctx.surface.element
  state <- Ref.read ctx.surface.state
  unless (sameMaybeGrid state.maybeGrid maybeGrid) do
    Ref.modify_ (\current -> current { maybeGrid = maybeGrid }) ctx.surface.state
    redrawNow ctx
    prepare ctx

themeChanged :: Ctx -> Effect Unit
themeChanged ctx = do
  ink <- readInk ctx.surface.element
  Ref.modify_ (\state -> state { ink = ink }) ctx.surface.state
  redrawNow ctx

setVisible :: Ctx -> Boolean -> Effect Unit
setVisible ctx visible = do
  when visible (Ref.modify_ (\state -> state { isForced = true }) ctx.surface.state)
  ctx.loop.setVisible visible

drawTarget :: Element -> Effect (Maybe Context2D)
drawTarget element = do
  canvas <- toMaybe <$> findCanvas ditheredCanvasSelector element
  case canvas of
    Nothing -> pure Nothing
    Just surface -> toMaybe <$> context2d surface

sourceImage :: Element -> Effect (Maybe Image)
sourceImage element = toMaybe <$> findImage ditheredSourceSelector element

acquireTexture :: forall r. Renderer -> Eff () (Scoped r) (Maybe Texture)
acquireTexture renderer = do
  maybeTexture <- liftEffect (toMaybe <$> renderer.createTexture)
  traverse (\texture -> acquireRelease (pure texture) \released -> liftEffect (renderer.deleteTexture released)) maybeTexture

activate :: forall r. Element -> Image -> Context2D -> Renderer -> Texture -> Eff () (Scoped r) DitheredRoot
activate element image target renderer texture = do
  reduceMotion <- liftEffect (matchesMedia reducedMotionQuery)
  ink <- liftEffect (readInk element)
  state <- liftEffect (Ref.new (initialRootState ink))
  let surface = { element, image, target, renderer, texture, reduceMotion, state }
  loop <- acquireFrameLoop (tick surface)
  run <- fiberRunner
  let ctx = { surface, loop, run }
  listen (imageTarget image) "load" \_ -> do
    grid <- measureGrid element
    Ref.modify_ (\current -> current { hasFailed = false, maybeGrid = grid }) state
    prepare ctx
  listen (imageTarget image) "error" \_ -> failRoot surface
  observeResize element (resize ctx)
  observeAttributes documentElement [ "class" ] (themeChanged ctx)
  liftEffect do
    failed <- imageFailed image
    when failed (failRoot surface)
    resize ctx
  pure { setVisible: setVisible ctx }

decline :: forall r. Element -> Eff () (Scoped r) DitheredRoot
decline element = do
  liftEffect (showSource element)
  pure inertRoot

acquireDitheredRoot :: forall r. Element -> Maybe Renderer -> Eff () (Scoped r) DitheredRoot
acquireDitheredRoot element maybeRenderer = do
  acquireMarker element
  maybeTarget <- liftEffect (drawTarget element)
  maybeImage <- liftEffect (sourceImage element)
  case maybeRenderer, maybeTarget, maybeImage of
    Just renderer, Just target, Just image -> do
      maybeTexture <- acquireTexture renderer
      case maybeTexture of
        Just texture -> activate element image target renderer texture
        Nothing -> decline element
    _, _, _ -> decline element
