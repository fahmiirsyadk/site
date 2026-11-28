module Site.Dom
  ( Node
  , Element
  , Canvas
  , Image
  , Target
  , Event
  , Size
  , FrameLoop
  , elementNode
  , elementTarget
  , canvasElement
  , imageTarget
  , documentTarget
  , documentElement
  , toCanvas
  , isConnected
  , now
  , devicePixelRatio
  , isDocumentVisible
  , boundingSize
  , attribute
  , setAttribute
  , querySelector
  , preventDefault
  , requestFrame
  , cancelFrame
  , requestIdle
  , addListener
  , observeResizeImpl
  , observeAttributesImpl
  , observeIntersectionImpl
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

import Data.Foldable (traverse_)
import Data.Maybe (Maybe(..), isNothing)
import Data.Nullable (Nullable, toMaybe)
import Effect (Effect)
import Effect.Class (liftEffect)
import Effect.Ref as Ref
import EffectTS (Eff, callback)
import EffectTS.Scope (Scoped, acquireRelease)
import EffectTS.Stream (Stream)
import EffectTS.Stream as Stream

foreign import data Node :: Type

foreign import data Element :: Type

foreign import data Canvas :: Type

foreign import data Image :: Type

foreign import data Target :: Type

foreign import data Event :: Type

type Size = { width :: Number, height :: Number }

type FrameLoop = { invalidate :: Effect Unit, setVisible :: Boolean -> Effect Unit }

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

toCanvas :: Element -> Maybe Canvas
toCanvas = toCanvasImpl >>> toMaybe

attribute :: String -> Element -> Effect (Maybe String)
attribute name element = toMaybe <$> attributeImpl name element

querySelector :: String -> Effect (Maybe Element)
querySelector selector = toMaybe <$> querySelectorImpl selector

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
observeAttributes element names onChange = released (observeAttributesImpl element names onChange)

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
attachedStream attach element = Stream.callback \_ -> whenConnected (elementNode element) *> attach element
