module Site.HollowMark
  ( hollowStateAttribute
  , hollowDraggingAttribute
  , moonTexturePath
  , waitForHollowSetup
  , attachHollowMark
  ) where

import Prelude

import Data.Foldable (for_, traverse_)
import Data.Function.Uncurried (runFn2)
import Data.Maybe (Maybe(..), maybe)
import Data.Nullable (toMaybe)
import Data.Tuple (Tuple(..))
import Effect (Effect)
import Effect.Class (liftEffect)
import Effect.Ref as Ref
import EffectTS (Eff, callback, catchAll, never, optional, retry, spaced, tapError)
import EffectTS.Option (toMaybe) as Opt
import EffectTS.Scope (Scoped, acquireRelease, fiberRunner, scoped)
import Site.Ffi.Config (reducedMotionQuery)
import Site.Ffi.Browser (matchesMedia)
import Site.Dom (acquireFrameLoop, attribute, listen, listenCapture, observeAttributes, observeIntersection, observeResize, querySelector, toCanvas, waitForIdle)
import Site.Ffi.Dom (Canvas, Image, boundingSize, devicePixelRatio, documentTarget, isDocumentVisible, now, observeAttributesImpl)
import Web.HTML.HTMLCanvasElement as HTMLCanvasElement
import Web.DOM.Element as Element
import Web.HTML.HTMLImageElement as HTMLImageElement
import Web.Event.Event as Event
import Web.DOM.Element (Element)
import Site.Hollow.Simulation (applyPointer, hollowFrame, initialHollowState, isSameUniforms, rasterLayout)
import Site.Sea.Simulation (PointerKind(..))
import Site.Ffi.HollowMark (Bytes, GL, HollowUnavailable, Renderer, Vertices, acquireHollowContext, acquireHollowRenderer, capturePointer, clearImageSource, createImage, decodeHollowMesh, fetchBytes, hollowMarkClass, hollowMeshPath, isContextLost, isImageLoaded, labInteractionHovered, labInteractionKey, pointerOf, setCanvasSize)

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
markStatus canvas status = Element.setAttribute hollowStateAttribute status (HTMLCanvasElement.toElement canvas)

readLabHover :: Canvas -> Effect Number
readLabHover canvas = do
  value <- attribute labInteractionAttribute (HTMLCanvasElement.toElement canvas)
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
  let element = HTMLCanvasElement.toElement canvas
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

  listen (HTMLImageElement.toEventTarget moon) "load" (\_ -> uploadMoon)
  loaded <- liftEffect (isImageLoaded moon)
  when loaded (liftEffect uploadMoon)

  for_ pointerKinds \(Tuple type_ kind) ->
    listenCapture (Element.toEventTarget element) type_ \event ->
      for_ (toMaybe (pointerOf event)) \pointer -> do
        when (isDown kind) (capturePointer pointer.pointerId canvas)
        Event.preventDefault event
        time <- now
        size <- boundingSize element
        Ref.modify_ (\current -> runFn2 applyPointer current { kind, x: pointer.clientX, now: time, width: size.width }) state
        unless (isMove kind) do
          dragging <- _.isDragging <$> Ref.read state
          Element.setAttribute hollowDraggingAttribute (if dragging then "true" else "false") element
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
          listen (Element.toEventTarget element) "webglcontextlost" \event -> do
            Event.preventDefault event
            run (liftEffect (markStatus canvas "lost"))
          listen (Element.toEventTarget element) "webglcontextrestored" \_ ->
            run (generation canvas gl vertices moon)
          liftEffect (run (generation canvas gl vertices moon))
