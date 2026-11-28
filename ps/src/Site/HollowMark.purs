module Site.HollowMark
  ( GL
  , Vertices
  , Bytes
  , Renderer
  , HollowUnavailable
  , hollowMarkClass
  , hollowMeshPath
  , labInteractionKey
  , labInteractionHovered
  , acquireHollowContext
  , acquireHollowRenderer
  , decodeHollowMesh
  , fetchBytes
  , createImage
  , clearImageSource
  , isImageLoaded
  , isContextLost
  , pointerOf
  , capturePointer
  , setCanvasSize
  , hollowStateAttribute
  , hollowDraggingAttribute
  , moonTexturePath
  , waitForHollowSetup
  , attachHollowMark
  ) where

import Prelude

import Data.Foldable (for_, traverse_)
import Data.Function.Uncurried (runFn2)
import Data.Maybe (Maybe(..), maybe)
import Data.Nullable (Nullable, toMaybe)
import Data.Tuple (Tuple(..))
import Effect (Effect)
import Effect.Class (liftEffect)
import Effect.Ref as Ref
import EffectTS (Eff, callback, catchAll, never, optional, retry, spaced, tapError)
import EffectTS.Option (Option, toMaybe) as Opt
import EffectTS.Scope (Scoped, acquireRelease, fiberRunner, scoped)
import Site.AppCommand (reducedMotionQuery)
import Site.Browser (matchesMedia)
import Site.Dom (Canvas, Element, Event, Image, acquireFrameLoop, attribute, boundingSize, canvasElement, devicePixelRatio, documentTarget, elementTarget, imageTarget, isDocumentVisible, listen, listenCapture, now, observeAttributes, observeAttributesImpl, observeIntersection, observeResize, preventDefault, querySelector, setAttribute, toCanvas, waitForIdle)
import Site.Hollow.Simulation (HollowUniforms, RasterLayout, applyPointer, hollowFrame, initialHollowState, isSameUniforms, rasterLayout)
import Site.Sea.Simulation (PointerKind(..))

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

hollowStateAttribute :: String
hollowStateAttribute = "data-hollow"

hollowDraggingAttribute :: String
hollowDraggingAttribute = "data-dragging"

moonTexturePath :: String
moonTexturePath = "/assets/images/lroc-color-1k.webp"

labInteractionAttribute :: String
labInteractionAttribute = "data-" <> labInteractionKey

visibilityMargin :: String
visibilityMargin = "120px"

contextRetrySpacing :: Number
contextRetrySpacing = 500.0

contextRetryTimes :: Int
contextRetryTimes = 40

isHollowStarting :: Element -> Effect Boolean
isHollowStarting canvas = (_ == Just "starting") <$> attribute hollowStateAttribute canvas

waitForHollowSetup :: forall e r. Eff e r Unit
waitForHollowSetup = callback \resume -> do
  found <- querySelector ("." <> hollowMarkClass)
  starting <- maybe (pure false) isHollowStarting found
  case found of
    Just canvas | starting -> do
      stopRef <- Ref.new (pure unit)
      stop <- observeAttributesImpl canvas [ hollowStateAttribute ] do
        still <- isHollowStarting canvas
        unless still do
          join (Ref.read stopRef)
          resume unit
      Ref.write stop stopRef
      pure stop
    _ -> resume unit $> pure unit

markStatus :: Canvas -> String -> Effect Unit
markStatus canvas status = setAttribute hollowStateAttribute status (canvasElement canvas)

readLabHover :: Canvas -> Effect Number
readLabHover canvas = do
  value <- attribute labInteractionAttribute (canvasElement canvas)
  pure (if value == Just labInteractionHovered then 1.0 else 0.0)

pointerKinds :: Array (Tuple String PointerKind)
pointerKinds =
  [ Tuple "pointerdown" Down
  , Tuple "pointermove" Move
  , Tuple "pointerup" Up
  , Tuple "pointercancel" Up
  ]

isDown :: PointerKind -> Boolean
isDown = case _ of
  Down -> true
  _ -> false

isMove :: PointerKind -> Boolean
isMove = case _ of
  Move -> true
  _ -> false

animate :: forall e r. Canvas -> Renderer -> Image -> Eff e (Scoped r) Unit
animate canvas renderer moon = do
  let element = canvasElement canvas
  startedAt <- liftEffect now
  reduceMotion <- liftEffect (matchesMedia reducedMotionQuery)
  initialHover <- liftEffect (readLabHover canvas)
  state <- liftEffect (Ref.new (initialHollowState startedAt))
  layoutRef <- liftEffect (Ref.new Nothing)
  previous <- liftEffect (Ref.new Nothing)
  labHoverTarget <- liftEffect (Ref.new initialHover)
  intersecting <- liftEffect (Ref.new false)
  drawn <- liftEffect (Ref.new false)
  let
    draw layout timestamp = do
      current <- Ref.read state
      target <- Ref.read labHoverTarget
      let
        frame = runFn2 hollowFrame current
          { timestamp
          , startedAt
          , reduceMotion
          , labHoverTarget: target
          , canvasWidth: layout.canvasWidth
          , canvasHeight: layout.canvasHeight
          }
      Ref.write frame.state state
      unchanged <- maybe false (\last -> runFn2 isSameUniforms last frame.uniforms) <$> Ref.read previous
      unless unchanged do
        renderer.draw frame.uniforms
        Ref.write (Just frame.uniforms) previous
        hasDrawn <- Ref.read drawn
        unless hasDrawn do
          Ref.write true drawn
          markStatus canvas "ready"

  loop <- acquireFrameLoop \timestamp -> do
    lost <- renderer.isLost
    if lost then pure false
    else do
      Ref.read layoutRef >>= traverse_ \layout -> draw layout timestamp
      pure (not reduceMotion)

  let
    redraw = do
      Ref.write Nothing previous
      loop.invalidate

    uploadMoon = do
      renderer.uploadMoon moon
      redraw

    applyLayout = do
      size <- boundingSize element
      unless (size.width < 1.0 || size.height < 1.0) do
        ratio <- devicePixelRatio
        let layout = runFn2 rasterLayout size ratio
        Ref.write (Just layout) layoutRef
        setCanvasSize layout canvas
        renderer.resize layout
        redraw

    updateVisibility = do
      isIntersecting <- Ref.read intersecting
      visible <- isDocumentVisible
      loop.setVisible (isIntersecting && visible)

  listen (imageTarget moon) "load" (\_ -> uploadMoon)
  loaded <- liftEffect (isImageLoaded moon)
  when loaded (liftEffect uploadMoon)

  for_ pointerKinds \(Tuple type_ kind) ->
    listenCapture (elementTarget element) type_ \event ->
      for_ (toMaybe (pointerOf event)) \pointer -> do
        when (isDown kind) (capturePointer pointer.pointerId canvas)
        preventDefault event
        time <- now
        size <- boundingSize element
        Ref.modify_ (\current -> runFn2 applyPointer current { kind, x: pointer.clientX, now: time, width: size.width }) state
        unless (isMove kind) do
          dragging <- _.isDragging <$> Ref.read state
          setAttribute hollowDraggingAttribute (if dragging then "true" else "false") element
        loop.invalidate

  observeResize element applyLayout
  observeAttributes element [ labInteractionAttribute ] do
    readLabHover canvas >>= flip Ref.write labHoverTarget
    loop.invalidate
  observeIntersection element visibilityMargin \entries -> do
    for_ entries \isIntersecting -> Ref.write isIntersecting intersecting
    updateVisibility
  listen documentTarget "visibilitychange" (\_ -> updateVisibility)

  liftEffect applyLayout

generation :: Canvas -> GL -> Vertices -> Image -> Eff () () Unit
generation canvas gl vertices moon =
  scoped
    ( do
        liftEffect (markStatus canvas "starting")
        renderer <- acquireHollowRenderer gl vertices
        animate canvas renderer moon
        never
    )
    # catchAll \_ -> liftEffect do
        lost <- isContextLost gl
        markStatus canvas (if lost then "lost" else "failed")

loadMesh :: forall e r. Eff e r (Maybe Vertices)
loadMesh = (_ >>= decodeHollowMesh >>> Opt.toMaybe) <$> optional (fetchBytes hollowMeshPath :: Eff ( "FetchFailed" :: {} ) r Bytes)

acquireMoon :: forall e r. Eff e (Scoped r) Image
acquireMoon = acquireRelease (liftEffect (createImage moonTexturePath)) (liftEffect <<< clearImageSource)

acquireContextWithRetry :: forall r. Canvas -> Eff ( "HollowUnavailable" :: HollowUnavailable ) (Scoped r) GL
acquireContextWithRetry canvas =
  acquireHollowContext canvas
    # tapError (\_ -> liftEffect (markStatus canvas "retrying"))
    # retry (spaced contextRetrySpacing) contextRetryTimes

attachHollowMark :: Element -> Eff () (Scoped ()) Unit
attachHollowMark element = for_ (toCanvas element) \canvas -> do
  liftEffect (markStatus canvas "starting")
  waitForIdle
  moon <- acquireMoon
  maybeVertices <- loadMesh
  case maybeVertices of
    Nothing -> liftEffect (markStatus canvas "failed")
    Just vertices -> do
      maybeGl <- optional (acquireContextWithRetry canvas)
      case maybeGl of
        Nothing -> liftEffect (markStatus canvas "failed")
        Just gl -> do
          run <- fiberRunner
          listen (elementTarget element) "webglcontextlost" \event -> do
            preventDefault event
            run (liftEffect (markStatus canvas "lost"))
          listen (elementTarget element) "webglcontextrestored" \_ ->
            run (generation canvas gl vertices moon)
          liftEffect (run (generation canvas gl vertices moon))
