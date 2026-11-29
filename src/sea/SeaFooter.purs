module Site.SeaFooter
  ( seaStateAttribute
  , attachSeaFooter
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
import EffectTS (Eff, catchAll, never, optional, retry, spaced, tapError, timeoutOption)
import EffectTS.Scope (Scoped, fiberRunner, scoped)
import Site.Ffi.Config (reducedMotionQuery)
import Site.Ffi.Browser (matchesMedia)
import Site.Dom (acquireFrameLoop, attribute, listen, listenCapture, observeAttributes, observeIntersection, observeResize, toCanvas, waitForIdle)
import Site.Ffi.Dom (Canvas, boundingSize, devicePixelRatio, documentElement, documentTarget, isDocumentVisible, now)
import Web.HTML.HTMLCanvasElement as HTMLCanvasElement
import Web.DOM.Element as Element
import Web.Event.Event as Event
import Web.DOM.Element (Element)
import Site.HollowMark (waitForHollowSetup)
import Site.Ffi.HollowMark (labInteractionHovered, labInteractionKey)
import Site.Sea.Simulation (PointerKind(..), applyPointer, initialSeaState, isSameUniforms, renderLayout, seaFrame)
import Site.Ffi.SeaFooter (GL, Renderer, SeaUnavailable, acquireSeaContext, acquireSeaRenderer, capturePointer, darkClassName, hasRootClass, isContextLost, parentElementImpl, pointerOf, setCanvasSize)

seaStateAttribute :: String
seaStateAttribute = "data-sea"

labInteractionAttribute :: String
labInteractionAttribute = "data-" <> labInteractionKey

visibilityMargin :: String
visibilityMargin = "120px"

contextRetrySpacing :: Number
contextRetrySpacing = 500.0

contextRetryTimes :: Int
contextRetryTimes = 40

hollowSetupWaitLimit :: Number
hollowSetupWaitLimit = 3000.0

markStatus :: Canvas -> String -> Effect Unit
markStatus canvas status = Element.setAttribute seaStateAttribute status (HTMLCanvasElement.toElement canvas)

parentElementOf :: Element -> Effect (Maybe Element)
parentElementOf element = toMaybe <$> parentElementImpl element

readLabHover :: Maybe Element -> Effect Number
readLabHover parent = do
  value <- maybe (pure Nothing) (attribute labInteractionAttribute) parent
  pure (if value == Just labInteractionHovered then 1.0 else 0.0)

isDarkTheme :: Effect Boolean
isDarkTheme = hasRootClass darkClassName

pointerKinds :: Array (Tuple String PointerKind)
pointerKinds =
  [ Tuple "pointerdown" Down
  , Tuple "pointermove" Move
  , Tuple "pointerup" Up
  , Tuple "pointercancel" Up
  ]

animate :: forall e r. Canvas -> Renderer -> Eff e (Scoped r) Unit
animate canvas renderer = do
  let element = HTMLCanvasElement.toElement canvas
  startedAt <- liftEffect now
  reduceMotion <- liftEffect (matchesMedia reducedMotionQuery)
  parent <- liftEffect (parentElementOf element)
  initialHover <- liftEffect (readLabHover parent)
  initialDark <- liftEffect isDarkTheme
  state <- liftEffect (Ref.new (runFn2 initialSeaState startedAt initialHover))
  layoutRef <- liftEffect (Ref.new Nothing)
  previous <- liftEffect (Ref.new Nothing)
  labHoverTarget <- liftEffect (Ref.new initialHover)
  darkRef <- liftEffect (Ref.new initialDark)
  intersecting <- liftEffect (Ref.new false)
  drawn <- liftEffect (Ref.new false)
  let
    draw layout timestamp = do
      current <- Ref.read state
      target <- Ref.read labHoverTarget
      dark <- Ref.read darkRef
      let
        frame = runFn2 seaFrame current
          { timestamp
          , startedAt
          , labHoverTarget: target
          , scene: { width: layout.sceneWidth, height: layout.sceneHeight }
          , isDark: dark
          , reduceMotion
          }
      Ref.write frame.state state
      unchanged <- maybe false (\last -> runFn2 isSameUniforms last frame.uniforms) <$> Ref.read previous
      unless unchanged do
        renderer.draw layout frame.uniforms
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
    applyLayout = do
      size <- boundingSize element
      unless (size.width < 1.0 || size.height < 1.0) do
        ratio <- devicePixelRatio
        let layout = runFn2 renderLayout size ratio
        Ref.write (Just layout) layoutRef
        Ref.write Nothing previous
        setCanvasSize layout canvas
        renderer.resize layout
        loop.invalidate

    updateVisibility = do
      isIntersecting <- Ref.read intersecting
      visible <- isDocumentVisible
      loop.setVisible (isIntersecting && visible)

  for_ pointerKinds \(Tuple type_ kind) ->
    listenCapture (Element.toEventTarget element) type_ \event ->
      for_ (toMaybe (pointerOf event)) \pointer -> do
        case kind of
          Down -> capturePointer pointer.pointerId element
          _ -> pure unit
        Event.preventDefault event
        size <- boundingSize element
        Ref.modify_ (\current -> runFn2 applyPointer current { kind, position: { x: pointer.clientX, y: pointer.clientY }, size }) state
        loop.invalidate

  observeResize element applyLayout

  root <- liftEffect documentElement
  observeAttributes root [ "class" ] do
    dark <- isDarkTheme
    Ref.write dark darkRef
    loop.invalidate

  for_ parent \lab -> observeAttributes lab [ labInteractionAttribute ] do
    readLabHover parent >>= flip Ref.write labHoverTarget
    loop.invalidate

  observeIntersection element visibilityMargin \entries -> do
    for_ entries \isIntersecting -> Ref.write isIntersecting intersecting
    updateVisibility

  listen documentTarget "visibilitychange" (\_ -> updateVisibility)

  liftEffect applyLayout

generation :: Canvas -> GL -> Eff () () Unit
generation canvas gl =
  scoped
    ( do
        liftEffect (markStatus canvas "starting")
        renderer <- acquireSeaRenderer gl
        animate canvas renderer
        never
    )
    # catchAll \_ -> liftEffect do
        lost <- isContextLost gl
        markStatus canvas (if lost then "lost" else "failed")

acquireContextWithRetry :: forall r. Canvas -> Eff ( "SeaUnavailable" :: SeaUnavailable ) (Scoped r) GL
acquireContextWithRetry canvas =
  acquireSeaContext canvas
    # tapError (\_ -> liftEffect (markStatus canvas "retrying"))
    # retry (spaced contextRetrySpacing) contextRetryTimes

attachSeaFooter :: Element -> Eff () (Scoped ()) Unit
attachSeaFooter element = for_ (toCanvas element) \canvas -> do
  liftEffect (markStatus canvas "starting")
  waitForIdle
  void (timeoutOption hollowSetupWaitLimit waitForHollowSetup)
  maybeGl <- optional (acquireContextWithRetry canvas)
  case maybeGl of
    Nothing -> liftEffect (markStatus canvas "failed")
    Just gl -> do
      run <- fiberRunner
      listen (Element.toEventTarget element) "webglcontextlost" \event -> do
        Event.preventDefault event
        run (liftEffect (markStatus canvas "lost"))
      listen (Element.toEventTarget element) "webglcontextrestored" \_ ->
        run (generation canvas gl)
      liftEffect (run (generation canvas gl))
