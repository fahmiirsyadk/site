module Site.ReadingBrowser
  ( contentScrollSelector
  , closestImpl
  , descendantImpl
  , scrollTopOf
  , scrollRangeOf
  , measureGeometry
  , scrollElementTo
  , targetContains
  , containsTarget
  , windowTarget
  , readingProgressStream
  , scrollToReadingProgress
  ) where

import Prelude

import Data.Function.Uncurried (runFn2)
import Data.Maybe (Maybe(..))
import Data.Foldable (for_)
import Data.Nullable (Nullable, toMaybe)
import Data.Number (max)
import Effect (Effect)
import Effect.Class (liftEffect)
import Effect.Ref as Ref
import EffectTS (Eff, never)
import EffectTS.Stream (Stream)
import EffectTS.Stream as Stream
import Site.AppCommand (reducedMotionQuery)
import Site.Browser (matchesMedia)
import Site.Dom (Element, Event, Target, acquireFrameLoop, documentTarget, elementNode, elementTarget, listen, listenCapture, listenPassiveCapture, observeResize, querySelector, whenConnected)
import Site.Reading (Geometry, ReadingProgress, progressScrollTarget, readingProgressOf, scrollPercentage)

foreign import contentScrollSelector :: String

foreign import closestImpl :: String -> Element -> Effect (Nullable Element)

foreign import descendantImpl :: String -> Element -> Effect (Nullable Element)

foreign import scrollTopOf :: Element -> Effect Number

foreign import scrollRangeOf :: Element -> Effect Number

foreign import measureGeometry :: Element -> Element -> Effect Geometry

foreign import scrollElementTo :: Element -> Number -> Boolean -> Effect Unit

foreign import targetContains :: Element -> Event -> Boolean

foreign import containsTarget :: Element -> Event -> Boolean

foreign import windowTarget :: Target

postProseSelector :: String
postProseSelector = ".post-prose"

readingProgressStream :: Element -> Stream () () ReadingProgress
readingProgressStream layout = Stream.callback \emit -> do
  whenConnected (elementNode layout)
  measuredRef <- liftEffect (Ref.new Nothing)
  measuredRange <- liftEffect (Ref.new 0.0)
  emittedRef <- liftEffect (Ref.new Nothing)
  let
    headingsFor root prose range = do
      measured <- Ref.read measuredRef
      lastRange <- Ref.read measuredRange
      case measured of
        Just progress | lastRange == range -> pure progress
        _ -> do
          progress <- readingProgressOf <$> measureGeometry root prose
          Ref.write (Just progress) measuredRef
          Ref.write range measuredRange
          pure progress

    draw :: Effect Boolean
    draw = do
      maybeRoot <- toMaybe <$> closestImpl contentScrollSelector layout
      maybeProse <- toMaybe <$> descendantImpl postProseSelector layout
      case maybeRoot, maybeProse of
        Just root, Just prose -> do
          top <- scrollTopOf root
          range <- max 0.0 <$> scrollRangeOf root
          measured <- headingsFor root prose range
          let
            progress :: ReadingProgress
            progress = { percent: runFn2 scrollPercentage top range, headings: measured.headings }
          previous <- Ref.read emittedRef
          when (previous /= Just progress) do
            Ref.write (Just progress) emittedRef
            emit progress
          pure false
        _, _ -> pure false

  frame <- acquireFrameLoop (\_ -> draw)
  let
    invalidateLayout = do
      Ref.write Nothing measuredRef
      frame.invalidate

  listenPassiveCapture documentTarget "scroll" \event ->
    when (targetContains layout event) frame.invalidate
  observeResize layout invalidateLayout
  listenCapture documentTarget "load" \event ->
    when (containsTarget layout event) invalidateLayout
  listen (elementTarget layout) "transitionend" \_ -> invalidateLayout
  listen windowTarget "resize" \_ -> invalidateLayout

  liftEffect (frame.setVisible true)
  never

scrollToReadingProgress :: Number -> Eff () () Unit
scrollToReadingProgress percent = liftEffect do
  maybeRoot <- querySelector contentScrollSelector
  for_ maybeRoot \root -> do
    range <- max 0.0 <$> scrollRangeOf root
    reduce <- matchesMedia reducedMotionQuery
    scrollElementTo root (runFn2 progressScrollTarget range percent) reduce
