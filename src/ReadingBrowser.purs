module Site.ReadingBrowser
  ( readingProgressStream
  , scrollToReadingProgress
  ) where

import Prelude

import Data.Function.Uncurried (runFn2)
import Data.Maybe (Maybe(..))
import Data.Array as Array
import Data.Foldable (for_)
import Data.Int as Int
import Data.String as String
import Data.Traversable (traverse)
import Data.Number (max)
import Effect (Effect)
import Effect.Class (liftEffect)
import Effect.Ref as Ref
import EffectTS (Eff, never)
import EffectTS.Stream (Stream)
import EffectTS.Stream as Stream
import Site.Config (contentScrollSelector, reducedMotionQuery)
import Site.Ffi.Browser (matchesMedia)
import Site.Dom (acquireFrameLoop, listen, listenCapture, listenPassiveCapture, observeResize, querySelector, whenConnected)
import Site.Ffi.Dom (documentTarget, windowTarget)
import Web.DOM.Element as Element
import Web.DOM.Element (Element)
import Site.Reading (ReadingProgress, progressScrollTarget, readingProgressOf, scrollPercentage)
import Site.Ffi.ReadingBrowser (Geometry, HeadingGeometry, scrollElementTo)
import Web.DOM.Node as Node
import Web.DOM.NodeList as NodeList
import Web.DOM.ParentNode (QuerySelector(..))
import Web.DOM.ParentNode as ParentNode
import Web.Event.Event (Event)
import Web.Event.Event as Event

postProseSelector :: String
postProseSelector = ".post-prose"

scrollRangeOf :: Element -> Effect Number
scrollRangeOf element = (-) <$> Element.scrollHeight element <*> Element.clientHeight element

headingLevel :: String -> Int
headingLevel tag = case Int.fromString (String.drop 1 tag) of
  Just level | 2 <= level && level <= 4 -> level
  _ -> 2

headingGeometry :: Element -> Effect HeadingGeometry
headingGeometry heading = do
  id <- Element.id heading
  rect <- Element.getBoundingClientRect heading
  pure { id, level: headingLevel (Element.tagName heading), top: rect.top }

measureGeometry :: Element -> Element -> Effect Geometry
measureGeometry root prose = do
  scrollTop <- Element.scrollTop root
  scrollHeight <- Element.scrollHeight root
  clientHeight <- Element.clientHeight root
  rect <- Element.getBoundingClientRect root
  nodes <- ParentNode.querySelectorAll (QuerySelector "h2, h3, h4") (Element.toParentNode prose) >>= NodeList.toArray
  headings <- traverse headingGeometry (Array.mapMaybe Element.fromNode nodes)
  pure { scrollTop, scrollHeight, clientHeight, rootTop: rect.top, headings: Array.filter (\heading -> heading.id /= "") headings }

eventNode :: Event -> Maybe Node.Node
eventNode event = Event.target event >>= Node.fromEventTarget

targetContains :: Element -> Event -> Effect Boolean
targetContains element event = case eventNode event of
  Just node -> Node.contains node (Element.toNode element)
  Nothing -> pure false

containsTarget :: Element -> Event -> Effect Boolean
containsTarget element event = case eventNode event of
  Just node -> Node.contains (Element.toNode element) node
  Nothing -> pure false

readingProgressStream :: Element -> Stream () () ReadingProgress
readingProgressStream layout = Stream.callback \emit -> do
  whenConnected (Element.toNode layout)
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
      maybeRoot <- Element.closest (QuerySelector contentScrollSelector) layout
      maybeProse <- ParentNode.querySelector (QuerySelector postProseSelector) (Element.toParentNode layout)
      case maybeRoot, maybeProse of
        Just root, Just prose -> do
          top <- Element.scrollTop root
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
    targetContains layout event >>= \inside -> when inside frame.invalidate
  observeResize layout invalidateLayout
  listenCapture documentTarget "load" \event ->
    containsTarget layout event >>= \inside -> when inside invalidateLayout
  listen (Element.toEventTarget layout) "transitionend" \_ -> invalidateLayout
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
