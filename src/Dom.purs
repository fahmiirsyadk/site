module Site.Dom
  ( FrameLoop
  , toCanvas
  , attribute
  , Size
  , querySelector
  , boundingSize
  , isDocumentVisible
  , toggleRootClass
  , attributeObserver
  , listen
  , listenCapture
  , listenPassiveCapture
  , observeResize
  , observeAttributes
  , observeIntersection
  , afterPaint
  , waitForIdle
  , whenConnected
  , acquireFrameLoop
  , attachedStream
  ) where

import Prelude

import Data.Foldable (for_, traverse_)
import Data.Maybe (Maybe(..), isNothing)
import Effect (Effect)
import Effect.Class (liftEffect)
import Effect.Ref as Ref
import EffectTS (Eff, callback)
import EffectTS.Scope (Scoped, acquireRelease)
import EffectTS.Stream (Stream)
import EffectTS.Stream as Stream
import Site.Ffi.Dom (Canvas, Target, addListener, cancelFrame, isConnected, observeIntersectionImpl, observeResizeImpl, requestFrame, requestIdle)
import Web.DOM.Document as Document
import Web.DOM.DOMTokenList as DOMTokenList
import Web.DOM.MutationObserver as MutationObserver
import Web.DOM.ParentNode (QuerySelector(..))
import Web.DOM.ParentNode as ParentNode
import Web.HTML (window)
import Web.HTML.HTMLDocument as HTMLDocument
import Web.HTML.HTMLDocument.VisibilityState (VisibilityState(..))
import Web.HTML.Window as Window
import Web.Event.Event (Event)
import Web.DOM.Node (Node)
import Web.DOM.Element as Element
import Web.HTML.HTMLCanvasElement as HTMLCanvasElement
import Web.DOM.Element (Element)

type FrameLoop = { invalidate :: Effect Unit, setVisible :: Boolean -> Effect Unit }

toCanvas :: Element -> Maybe Canvas
toCanvas = HTMLCanvasElement.fromElement

attribute :: String -> Element -> Effect (Maybe String)
attribute = Element.getAttribute

type Size = { width :: Number, height :: Number }

querySelector :: String -> Effect (Maybe Element)
querySelector selector =
  window >>= Window.document >>= (HTMLDocument.toParentNode >>> ParentNode.querySelector (QuerySelector selector))

boundingSize :: Element -> Effect Size
boundingSize element = do
  { width, height } <- Element.getBoundingClientRect element
  pure { width, height }

isDocumentVisible :: Effect Boolean
isDocumentVisible = window >>= Window.document >>= HTMLDocument.visibilityState <#> (_ == Visible)

toggleRootClass :: String -> Boolean -> Effect Unit
toggleRootClass name on = do
  document <- window >>= Window.document
  root <- Document.documentElement (HTMLDocument.toDocument document)
  for_ root \element -> Element.classList element >>= \classes -> void (DOMTokenList.toggleForce classes name on)

attributeObserver :: Element -> Array String -> Effect Unit -> Effect (Effect Unit)
attributeObserver element names onChange = do
  observer <- MutationObserver.mutationObserver \_ _ -> onChange
  MutationObserver.observe (Element.toNode element) { attributeFilter: names } observer
  pure (MutationObserver.disconnect observer)

released :: forall e r. Effect (Effect Unit) -> Eff e (Scoped r) Unit
released acquire = void (acquireRelease (liftEffect acquire) liftEffect)

listen :: forall e r. Target -> String -> (Event -> Effect Unit) -> Eff e (Scoped r) Unit
listen target type_ handler = released (addListener target type_ { capture: false, passive: false } handler)

listenCapture :: forall e r. Target -> String -> (Event -> Effect Unit) -> Eff e (Scoped r) Unit
listenCapture target type_ handler = released (addListener target type_ { capture: true, passive: false } handler)

listenPassiveCapture :: forall e r. Target -> String -> (Event -> Effect Unit) -> Eff e (Scoped r) Unit
listenPassiveCapture target type_ handler = released (addListener target type_ { capture: true, passive: true } handler)

observeResize :: forall e r. Element -> Effect Unit -> Eff e (Scoped r) Unit
observeResize element onResize = released (observeResizeImpl element onResize)

observeAttributes :: forall e r. Element -> Array String -> Effect Unit -> Eff e (Scoped r) Unit
observeAttributes element names onChange = released (attributeObserver element names onChange)

observeIntersection :: forall e r. Element -> String -> (Array Boolean -> Effect Unit) -> Eff e (Scoped r) Unit
observeIntersection element margin onChange = released (observeIntersectionImpl element margin onChange)

afterPaint :: forall e r. Eff e r Unit
afterPaint = callback \resume -> do
  second <- Ref.new Nothing
  first <- requestFrame \_ -> do
    handle <- requestFrame \_ -> resume unit
    Ref.write (Just handle) second
  pure do
    cancelFrame first
    Ref.read second >>= traverse_ cancelFrame

idleDeadlineMilliseconds :: Number
idleDeadlineMilliseconds = 250.0

waitForIdle :: forall e r. Eff e r Unit
waitForIdle = callback \resume -> requestIdle idleDeadlineMilliseconds (resume unit)

whenConnected :: forall e r. Node -> Eff e r Unit
whenConnected node = do
  connected <- liftEffect (isConnected node)
  unless connected (afterPaint *> whenConnected node)

makeFrameLoop :: (Number -> Effect Boolean) -> Effect { loop :: FrameLoop, dispose :: Effect Unit }
makeFrameLoop draw = do
  alive <- Ref.new true
  visible <- Ref.new false
  pending <- Ref.new Nothing
  let
    active = (&&) <$> Ref.read alive <*> Ref.read visible

    cancel = do
      Ref.read pending >>= traverse_ cancelFrame
      Ref.write Nothing pending

    invalidate :: Unit -> Effect Unit
    invalidate _ = do
      isActive <- active
      waiting <- Ref.read pending
      when (isActive && isNothing waiting) do
        handle <- requestFrame tick
        Ref.write (Just handle) pending

    tick :: Number -> Effect Unit
    tick timestamp = do
      Ref.write Nothing pending
      isActive <- active
      when isActive do
        continue <- draw timestamp
        when continue (invalidate unit)

    setVisible isVisible = do
      Ref.write isVisible visible
      if isVisible then invalidate unit else cancel

    dispose = do
      Ref.write false alive
      Ref.write false visible
      cancel
  pure { loop: { invalidate: invalidate unit, setVisible }, dispose }

acquireFrameLoop :: forall e r. (Number -> Effect Boolean) -> Eff e (Scoped r) FrameLoop
acquireFrameLoop draw =
  _.loop <$> acquireRelease (liftEffect (makeFrameLoop draw)) (\made -> liftEffect made.dispose)

attachedStream :: forall a. (Element -> Eff () (Scoped ()) Unit) -> Element -> Stream () () a
attachedStream attach element = Stream.callback \_ -> whenConnected (Element.toNode element) *> attach element
