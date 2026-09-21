-----------------------------------------------------------------------------
{-# LANGUAGE OverloadedStrings #-}
-----------------------------------------------------------------------------
-- | DOM measurement for the reading rail, ported from the source's
-- @Platform.Browser.Scroll.ts@. The rail component owns the subscription,
-- which coalesces scroll events and caches heading positions between layout
-- changes. Only the rail receives measurement actions.
--
-- Like the other widget modules it is written against "Miso.DSL" and never
-- runs on the native targets.
module Site.Widgets.Scroll
  ( watchReadingProgress
  , measureReadingProgress
  , scrollToProgress
  ) where
-----------------------------------------------------------------------------
import           Control.Concurrent (threadDelay)
import           Control.Exception (bracket)
import           Control.Monad (forM, forever, unless, void, when)
import           Data.IORef
import           Data.Maybe (isJust)
import           Data.Char (digitToInt)
import           Prelude hiding ((!!))
import           Miso.DSL
  ( create
  , fromJSVal
  , fromJSValUnchecked
  , jsg
  , setField
  , (!)
  , (#)
  , (!!)
  )
import           Miso.String (MisoString, unpack)
-----------------------------------------------------------------------------
import qualified Site.Config as Config
import           Site.Platform (prefersReducedMotion)
import qualified Site.FrameLoop as Frame
import qualified Site.Widgets.Browser as Browser
import           Site.Scroll
import           Site.Widgets.Gl (int, isAbsent, number)
-----------------------------------------------------------------------------
-- | Kept alive by Miso's subscription thread. Unmount kills that thread;
-- bracket removes listeners/observers and cancels the pending frame.
watchReadingProgress :: MisoString -> (ReadingProgress -> IO ()) -> IO ()
watchReadingProgress identifier sink = bracket Browser.newScope Browser.disposeScope $ \scope -> do
  document <- jsg "document"
  root <- document # "querySelector" $ Config.contentScrollSelector
  rail <- document # "getElementById" $ identifier
  missing <- (||) <$> isAbsent root <*> isAbsent rail
  unless missing $ do
    slider <- rail # "querySelector" $ ("[role=slider]" :: MisoString)
    layout <- rail # "closest" $ ("[data-post-layout]" :: MisoString)
    cached <- newIORef Nothing
    previous <- newIORef Nothing
    loop <- Browser.actionFrameLoop scope $ \_ -> do
      offset <- number root "scrollTop"
      height <- number root "scrollHeight"
      viewport <- number root "clientHeight"
      let range = max 0 (height - viewport)
      saved <- readIORef cached
      geometry <- case saved of
        Just (oldRange, progress) | oldRange == range -> pure progress
        _ -> do
          progress <- measureReadingProgress
          writeIORef cached (Just (range, progress))
          pure progress
      let progress = geometry { readingPercent = scrollPercentage offset range }
      lastProgress <- readIORef previous
      when (lastProgress /= Just progress) $ do
        writeIORef previous (Just progress)
        sink progress
    let invalidateLayout = writeIORef cached Nothing >> Frame.invalidate loop
    Browser.listen scope root "scroll" False (\_ -> Frame.invalidate loop)
    -- Image/font sizing, viewport changes, and route-entry transforms may
    -- move headings. They invalidate geometry; ordinary scrolling does not.
    options <- create
    void $ Browser.observe scope "ResizeObserver" (Just root) options (\_ -> invalidateLayout)
    void $ Browser.observe scope "ResizeObserver" (Just layout) options (\_ -> invalidateLayout)
    Browser.listen scope root "load" True (\_ -> invalidateLayout)
    Browser.listen scope root "transitionend" False (\_ -> invalidateLayout)
    window <- jsg "window"
    Browser.listen scope window "resize" False (\_ -> invalidateLayout)
    Browser.listen scope slider "keydown" False $ \event -> do
      key <- (fromJSVal =<< event ! "key") :: IO (Maybe MisoString)
      when (isJust (progressCommand =<< key)) $
        void $ event # "preventDefault" $ ()
    Frame.setVisible loop True
    forever (threadDelay 1000000000)
-----------------------------------------------------------------------------
-- | Measure the scroll container, its content, and every anchored heading,
-- then resolve the rail percentages. Returns an empty progress when the post
-- is not on screen.
measureReadingProgress :: IO ReadingProgress
measureReadingProgress = do
  document <- jsg "document"
  root <- document # "querySelector" $ Config.contentScrollSelector
  content <- document # "querySelector" $ Config.postProseSelector
  rootAbsent <- isAbsent root
  contentAbsent <- isAbsent content
  if rootAbsent || contentAbsent
    then pure emptyReadingProgress
    else do
      scrollTop <- number root "scrollTop"
      scrollHeight <- number root "scrollHeight"
      clientHeight <- number root "clientHeight"
      rootRect <- root # "getBoundingClientRect" $ ()
      rootTop <- number rootRect "top"
      nodes <- content # "querySelectorAll" $ Config.postHeadingSelector
      count <- int nodes "length"
      headings <- forM [0 .. count - 1] $ \index -> do
        node <- nodes !! index
        identifier <- fromJSValUnchecked =<< node ! "id"
        tagName <- fromJSValUnchecked =<< node ! "tagName"
        rect <- node # "getBoundingClientRect" $ ()
        top <- number rect "top"
        pure HeadingGeometry
          { geomId = identifier
          , geomLevel = levelFromTagName tagName
          , geomTop = top
          }
      pure (readingProgress Geometry
        { geometryScrollTop = scrollTop
        , geometryScrollHeight = scrollHeight
        , geometryClientHeight = clientHeight
        , geometryRootTop = rootTop
        , geometryHeadings = filter (not . null . geomId) headings
        })
-----------------------------------------------------------------------------
-- | Scroll the container so the given rail percentage is at the top. Smooth
-- unless the reader prefers reduced motion, matching the source.
scrollToProgress :: Int -> IO ()
scrollToProgress percent = do
  document <- jsg "document"
  root <- document # "querySelector" $ Config.contentScrollSelector
  absent <- isAbsent root
  unless absent $ do
    scrollHeight <- number root "scrollHeight"
    clientHeight <- number root "clientHeight"
    reduced <- prefersReducedMotion
    options <- create
    setField options "top"
      (progressScrollTarget (max 0.0 (scrollHeight - clientHeight)) percent :: Double)
    setField options "behavior"
      (if reduced then "auto" else "smooth" :: MisoString)
    void $ root # "scrollTo" $ [options]
-----------------------------------------------------------------------------
-- | @H2@ -> 2. Anything unexpected falls back to the outermost level, which
-- is the base tick class.
levelFromTagName :: MisoString -> Int
levelFromTagName tagName = case unpack tagName of
  ('H' : digit : _) | digit >= '2' && digit <= '4' -> digitToInt digit
  _ -> 2
