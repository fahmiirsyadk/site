-----------------------------------------------------------------------------
{-# LANGUAGE OverloadedStrings #-}
{-# LANGUAGE RecursiveDo      #-}
{-# LANGUAGE RecordWildCards   #-}
-----------------------------------------------------------------------------
-- | The dithered image widget, ported from the source's @DitheredImage.purs@
-- + @DitheredImage.ts@. WebGL1 draws the source image through an ordered
-- dither in the theme's ink color.
--
-- Unlike the sea and the hollow mark there can be many instances at once --
-- a post cover and every inline image in its body -- so this module keeps a
-- 'Registry' keyed by root element. 'attach' observes @document.body@ for
-- subtree child-list changes: Miso patches page content in place, so the
-- observer is what mounts roots on navigation and disposes them when their
-- page leaves the DOM. Each live root owns a 'Site.Widgets.Browser.Scope'
-- for its loop, listeners, observers, and GL resources. Roots carry a
-- @data-dither-initialized@ marker so a still-connected root is never
-- mounted twice, and a root disposed while it was removed is mounted again
-- if it comes back.
--
-- Like the other widget modules this is written against "Miso.DSL" and
-- carries no @foreign import javascript@, so it compiles for the native test
-- and prerender targets, where the effects are simply never run.
module Site.Widgets.Dither
  ( Registry
  , newRegistry
  , attach
  , dispose
  ) where
-----------------------------------------------------------------------------
import           Control.Monad (filterM, forM_, unless, void, when)
import           Data.IORef
  ( IORef
  , modifyIORef'
  , newIORef
  , readIORef
  , writeIORef
  )
import           Data.Maybe (listToMaybe)
import           Prelude hiding ((!!))
import           Miso.DSL
  ( Function (..)
  , JSVal
  , freeFunction
  , syncCallback1
  , create
  , fromJSValUnchecked
  , jsg
  , new
  , setField
  , toJSVal
  , (!)
  , (#)
  , (!!)
  )
import           Miso.String (MisoString, ms)
-----------------------------------------------------------------------------
import qualified Site.Config as Config
import           Site.Dither
import           Site.Platform (prefersReducedMotion)
import           Site.Widgets.Gl
import qualified Site.FrameLoop as Frame
import qualified Site.Widgets.Browser as Browser
import           Site.Widgets.Shaders
  ( ditheredImageFragment
  , ditheredImageVertex
  )
-----------------------------------------------------------------------------
-- | The per-instance GL objects and uniform locations.
data Resources = Resources
  { resGl             :: JSVal
  , resProgram        :: GlProgram
  , resImageTexture   :: JSVal
  , resBayerTexture   :: JSVal
  , resPositionBuffer :: JSVal
  , resTextureBuffer  :: JSVal
  , resTexCoordAt     :: Int
  , resResolution     :: JSVal
  , resTime           :: JSVal
  , resReveal         :: JSVal
  , resInk            :: JSVal
  }
-----------------------------------------------------------------------------
data DitherState = DitherState
  { dsLastFrame   :: Double
  , dsRevealStart :: Maybe Double
  , dsDisposed    :: Bool
  , dsLost        :: Bool
  , dsNeedsUpload :: Bool
  , dsUploaded    :: Bool
  , dsVisible     :: Bool
  , dsReady       :: Bool
  }
-----------------------------------------------------------------------------
-- | One mounted root: the element and everything acquired for it. 'Nothing'
-- means the root was marked initialized but failed to prepare -- a missing
-- canvas, no WebGL, a shader error -- and is showing its fallback image.
data Entry = Entry
  { entryRoot :: JSVal
  , entryLive :: Maybe Live
  }
-----------------------------------------------------------------------------
data Live = Live
  { liveRoot         :: JSVal
  , liveImage        :: JSVal
  , liveCanvas       :: JSVal
  , liveResources    :: IORef (Maybe Resources)
  , liveReduceMotion :: Bool
  , liveState        :: IORef DitherState
  , liveInk          :: IORef Rgb
  , liveScope        :: Browser.Scope
  , liveLoop         :: Frame.FrameLoop
  , liveRequestWork  :: IO ()
  }
-----------------------------------------------------------------------------
-- The live roots and the one body observer. The registry is owned by the
-- runtime; each live root owns its own scope.
data Registry = Registry
  { registryRef :: IORef [Entry]
  , registryScope :: Browser.Scope
  , visibilityObserverRef :: IORef (Maybe JSVal)
  , pendingRef :: IORef [JSVal]
  , attachedRef :: IORef Bool
  , workSchedulerRef :: IORef (IO ())
  }

newRegistry :: IO Registry
newRegistry = do
  scope <- Browser.newScope
  Registry <$> newIORef [] <*> pure scope
    <*> newIORef Nothing <*> newIORef [] <*> newIORef False
    <*> newIORef (pure ())

requestWork :: Registry -> IO ()
requestWork registry = readIORef (workSchedulerRef registry) >>= id

-- Allocate browser callbacks only at attach time; native prerendering also
-- constructs the registry, but never attaches it.
installWorkTimer :: Registry -> IO ()
installWorkTimer registry@Registry {..} = do
  timer <- newIORef Nothing
  window <- jsg "window"
  callback <- syncCallback1 $ \_ -> do
    writeIORef timer Nothing
    runWork registry
  let cancel = do
        handle <- readIORef timer
        forM_ handle $ \value -> void $ window # "clearTimeout" $ [value]
        writeIORef timer Nothing
  writeIORef workSchedulerRef $ do
    cancel
    handle <- window # "setTimeout" $ (callback, 180 :: Int)
    writeIORef timer (Just handle)
  Browser.own registryScope $ do
    writeIORef workSchedulerRef (pure ())
    cancel
    freeFunction (Function callback)

-- Each quiet period processes one upload or mount. Scroll events reset the
-- same timer, so shader setup and image uploads start after scrolling
-- settles. The canvas draws noise while the image upload is pending.
runWork :: Registry -> IO ()
runWork registry@Registry {..} = do
  entries <- readIORef registryRef
  uploads <- filterM (fmap dsNeedsUpload . readIORef . liveState)
    [live | Entry _ (Just live) <- entries]
  case uploads of
    live : _ -> do
      current <- isDitherRoot (liveRoot live)
      modifyIORef' (liveState live) (\state -> state { dsNeedsUpload = False })
      when current (loadImage live)
      requestWork registry
    [] -> mountNearby registry

-- IntersectionObserver retains every target passed to 'observe'. A target is
-- pending until the quiet-period worker promotes it into 'registryRef'.
-- Keep that set explicitly so route swaps can unobserve roots never mounted.
-----------------------------------------------------------------------------
-- | Discover uninitialized roots and set up the body observer that keeps the
-- registry in step with client-side navigation. Roots near the viewport are
-- queued for the next quiet period; below-fold roots remain pending. Idempotent.
attach :: Registry -> IO ()
attach registry@Registry {..} = do
  attached <- readIORef attachedRef
  if attached
    then syncRegistry registry
    else do
      installWorkTimer registry
      document <- jsg "document"
      body <- document ! "body"
      options <- create
      setField options "childList" True
      setField options "subtree" True
      void $ Browser.observe registryScope "MutationObserver" (Just body) options
        (\_ -> syncRegistry registry)
      void $ Browser.listen registryScope document "scroll" True
        (\_ -> requestWork registry)
      writeIORef attachedRef True
      ensureVisibilityObserver registry
      syncRegistry registry
-----------------------------------------------------------------------------
-- | Release every root and stop observing. A remount starts clean.
dispose :: Registry -> IO ()
dispose Registry {..} = do
  Browser.disposeScope registryScope
  pending <- readIORef pendingRef
  writeIORef pendingRef []
  visibilityObserver <- readIORef visibilityObserverRef
  forM_ visibilityObserver $ \value ->
    forM_ pending $ \root -> void $ value # "unobserve" $ [root]
  writeIORef visibilityObserverRef Nothing
  writeIORef attachedRef False
  entries <- readIORef registryRef
  writeIORef registryRef []
  forM_ entries disposeEntry
-----------------------------------------------------------------------------
-- | Dispose roots that left the DOM, then mount roots that appeared. The
-- removals run first so a content swap releases its GL contexts before the
-- incoming images acquire theirs.
syncRegistry :: Registry -> IO ()
syncRegistry registry@Registry {..} = do
  ensureVisibilityObserver registry
  entries <- readIORef registryRef
  current <- mapM (isDitherRoot . entryRoot) entries
  let kept = [ entry | (entry, True) <- zip entries current ]
      departed = [ entry | (entry, False) <- zip entries current ]
  writeIORef registryRef kept
  forM_ departed disposeEntry
  visibilityObserver <- readIORef visibilityObserverRef
  forM_ visibilityObserver $ \observer -> do
    forM_ departed $ \entry -> unobservePending registry observer (entryRoot entry)
    reconcilePending registry observer
  document <- jsg "document"
  roots <- document # "querySelectorAll" $ Config.ditheredImageSelector
  count <- int roots "length"
  forM_ [0 .. count - 1] $ \index -> do
    root <- roots !! index
    forM_ visibilityObserver $ \observer -> observeRoot observer root
    initialized <- readInitialized root
    if initialized
      then forgetPending registry root
      else do
        alreadyPending <- pendingMember registry root
        unless alreadyPending (modifyIORef' pendingRef (root :))
  requestWork registry

-- Pending roots are not in the registry until the quiet-period worker
-- mounts them. Reconcile that separate set as well: a route patch can remove
-- a below-fold root without ever producing a registry entry for it.
reconcilePending :: Registry -> JSVal -> IO ()
reconcilePending registry@Registry {..} observer = do
  pending <- readIORef pendingRef
  current <- mapM isDitherRoot pending
  forM_ [ root | (root, False) <- zip pending current ] $
    unobservePending registry observer

-- | Reconcile targets that have been observed but have not crossed the
-- viewport threshold. 'isConnected' alone is insufficient: a Miso patch can
-- leave a node attached while removing its dither-root attribute.
isDitherRoot :: JSVal -> IO Bool
isDitherRoot root = do
  connected <- fromJSValUnchecked =<< root ! "isConnected"
  matches <- fromJSValUnchecked =<< (root # "matches" $ Config.ditheredImageSelector)
  pure (connected && matches)

pendingMember :: Registry -> JSVal -> IO Bool
pendingMember Registry {..} root = do
  pending <- readIORef pendingRef
  or <$> mapM (Browser.sameNode root) pending

unobservePending :: Registry -> JSVal -> JSVal -> IO ()
unobservePending registry observer root = do
  void $ observer # "unobserve" $ [root]
  forgetPending registry root

-- | Drop a target from the pending set without unobserving it. Mounted roots
-- stay observed: the same observer now drives the visible/invisible pause.
forgetPending :: Registry -> JSVal -> IO ()
forgetPending Registry {..} root = do
  pending <- readIORef pendingRef
  remaining <- filterM (fmap not . Browser.sameNode root) pending
  writeIORef pendingRef remaining

-- | Re-observing an already observed target is a no-op, so this is safe to
-- call on every registry pass.
observeRoot :: JSVal -> JSVal -> IO ()
observeRoot observer root = void $ observer # "observe" $ [root]

-- | The registry entry owning a root, if it is mounted.
entryForRoot :: Registry -> JSVal -> IO (Maybe Entry)
entryForRoot Registry {..} root = do
  entries <- readIORef registryRef
  listToMaybe <$> filterM (\entry -> Browser.sameNode root (entryRoot entry)) entries

-- | Pause the ~20fps loop while a root is off screen and resume it on return.
setVisible :: Registry -> JSVal -> Bool -> IO ()
setVisible registry root visible = do
  entry <- entryForRoot registry root
  forM_ entry $ \Entry {..} ->
    forM_ entryLive $ \live -> do
      state <- readIORef (liveState live)
      when (dsVisible state /= visible) $ do
        writeIORef (liveState live) state { dsVisible = visible }
        Frame.setVisible (liveLoop live) visible
        when visible (redrawNow live)

-- | One observer for all dither roots. Its intersection callback drives the
-- visible/invisible pause. The quiet-period worker checks nearby roots
-- separately because the scroll container clips off-screen intersections.
ensureVisibilityObserver :: Registry -> IO ()
ensureVisibilityObserver registry@Registry {..} = do
  existing <- readIORef visibilityObserverRef
  case existing of
    Just _  -> pure ()
    Nothing -> do
      observerClass <- jsg "IntersectionObserver"
      unsupported <- isAbsent observerClass
      unless unsupported $ do
        options <- create
        observer <- Browser.observe registryScope "IntersectionObserver" Nothing options $ \entries -> do
          count <- int entries "length"
          forM_ [0 .. count - 1] $ \index -> do
            entry <- entries !! index
            target <- entry ! "target"
            intersecting <- fromJSValUnchecked =<< entry ! "isIntersecting"
            current <- isDitherRoot target
            when current (setVisible registry target intersecting)
        -- A closed scope yields null; leave the ref empty rather than
        -- retaining a disconnected observer.
        absent <- isAbsent observer
        unless absent (writeIORef visibilityObserverRef (Just observer))

-- | Prepare one nearby root after scrolling settles. Recheck its identity
-- here because a route change may have removed it while the timer waited.
mountNearby :: Registry -> IO ()
mountNearby registry@Registry {..} = do
  pending <- readIORef pendingRef
  mountNext pending
  where
    mountNext [] = pure ()
    mountNext (root : rest) = do
      current <- isDitherRoot root
      if not current
        then forgetPending registry root >> mountNext rest
        else do
          reachable <- withinReach root
          if reachable
            then do
              forgetPending registry root
              mountOne registry root
              onScreen <- isOnScreen root
              setVisible registry root onScreen
              requestWork registry
            else mountNext rest

-- | Whether the root is within the visible box plus one box of slack, in the
-- page's scroll container (or the viewport when the page has none).
withinReach :: JSVal -> IO Bool
withinReach target = do
  (containerTop, containerBottom) <- visibleBox
  rect <- target # "getBoundingClientRect" $ ()
  top <- number rect "top"
  bottom <- number rect "bottom"
  let height = containerBottom - containerTop
  pure (bottom > containerTop - height && top < containerBottom + height)

-- | Whether the root overlaps the visible box itself, with no slack.
isOnScreen :: JSVal -> IO Bool
isOnScreen target = do
  (containerTop, containerBottom) <- visibleBox
  rect <- target # "getBoundingClientRect" $ ()
  top <- number rect "top"
  bottom <- number rect "bottom"
  pure (bottom > containerTop && top < containerBottom)

-- | The scroll container's visible box, or the viewport when the page has no
-- container (the 404 shell).
visibleBox :: IO (Double, Double)
visibleBox = do
  document <- jsg "document"
  scroller <- document # "querySelector" $ Config.contentScrollSelector
  absent <- isAbsent scroller
  if absent
    then do
      window <- jsg "window"
      height <- number window "innerHeight"
      pure (0, height)
    else do
      container <- scroller # "getBoundingClientRect" $ ()
      top <- number container "top"
      bottom <- number container "bottom"
      pure (top, bottom)
-- | Mark a root and attempt the mount. The marker is written first so a
-- concurrent sync cannot double-mount; a failed preparation leaves it in
-- place with the fallback image visible.
mountOne :: Registry -> JSVal -> IO ()
mountOne registry@Registry {..} root = do
  void $ root # "setAttribute" $ ("data-" <> Config.ditherInitializedKey, "true" :: MisoString)
  image <- root # "querySelector" $ Config.ditheredSourceSelector
  canvas <- root # "querySelector" $ Config.ditheredCanvasSelector
  imageAbsent <- isAbsent image
  canvasAbsent <- isAbsent canvas
  live <- if imageAbsent || canvasAbsent
    then pure Nothing
    else do
      prepared <- prepareDitherImage canvas
      case prepared of
        Nothing -> do
          void $ root # "setAttribute" $ ("data-" <> Config.ditherFallbackKey, "true" :: MisoString)
          pure Nothing
        Just resources -> Just <$> createLive (requestWork registry) root image canvas resources
  modifyIORef' registryRef (Entry root live :)
-----------------------------------------------------------------------------
disposeEntry :: Entry -> IO ()
disposeEntry Entry {..} = do
  forM_ entryLive disposeLive
  void $ entryRoot # "removeAttribute" $ ("data-" <> Config.ditherInitializedKey)
  void $ entryRoot # "removeAttribute" $ ("data-" <> Config.ditherReadyKey)
  void $ entryRoot # "removeAttribute" $ ("data-" <> Config.ditherFallbackKey)
-----------------------------------------------------------------------------
readInitialized :: JSVal -> IO Bool
readInitialized root = do
  value <- root # "getAttribute" $ ("data-" <> Config.ditherInitializedKey)
  text <- fromJSValUnchecked value :: IO (Maybe MisoString)
  pure (text == Just "true")
-----------------------------------------------------------------------------
-- | Context, program, textures, buffers and uniforms, in the source's order.
-- 'Nothing' after releasing whatever was created.
prepareDitherImage :: JSVal -> IO (Maybe Resources)
prepareDitherImage canvas = do
  options <- create
  setField options "alpha" True
  setField options "premultipliedAlpha" False
  rawGl <- canvas # "getContext" $ ("webgl" :: MisoString, options)
  absent <- isAbsent rawGl
  if absent
    then pure Nothing
    else do
      program <- compileProgram rawGl ditheredImageVertex ditheredImageFragment "dithered-image"
      case program of
        Nothing -> releaseContext rawGl >> pure Nothing
        Just compiled -> do
          position <- attribLocation rawGl compiled "a_position"
          texCoord <- attribLocation rawGl compiled "a_texCoord"
          if position < 0 || texCoord < 0
            then do
              deleteProgram rawGl compiled
              releaseContext rawGl
              pure Nothing
            else do
              imageTexture <- rawGl # "createTexture" $ ()
              bayerTexture <- rawGl # "createTexture" $ ()
              positionBuffer <- rawGl # "createBuffer" $ ()
              textureBuffer <- rawGl # "createBuffer" $ ()
              anyAbsent <- or <$> mapM isAbsent [imageTexture, bayerTexture, positionBuffer, textureBuffer]
              if anyAbsent
                then do
                  forM_ [imageTexture, bayerTexture] $ \texture ->
                    unlessM (isAbsent texture) (void $ rawGl # "deleteTexture" $ [texture])
                  forM_ [positionBuffer, textureBuffer] $ \buffer ->
                    unlessM (isAbsent buffer) (void $ rawGl # "deleteBuffer" $ [buffer])
                  deleteProgram rawGl compiled
                  releaseContext rawGl
                  pure Nothing
                else do
                  setupState rawGl compiled position texCoord
                    imageTexture bayerTexture positionBuffer textureBuffer
                  resolution <- uniformLocation rawGl compiled "u_resolution"
                  time <- uniformLocation rawGl compiled "u_time"
                  reveal <- uniformLocation rawGl compiled "u_reveal"
                  ink <- uniformLocation rawGl compiled "u_ink"
                  pure (Just Resources
                    { resGl = rawGl
                    , resProgram = compiled
                    , resImageTexture = imageTexture
                    , resBayerTexture = bayerTexture
                    , resPositionBuffer = positionBuffer
                    , resTextureBuffer = textureBuffer
                    , resTexCoordAt = texCoord
                    , resResolution = resolution
                    , resTime = time
                    , resReveal = reveal
                    , resInk = ink
                    })
-----------------------------------------------------------------------------
setupState
  :: JSVal -> GlProgram -> Int -> Int
  -> JSVal -> JSVal -> JSVal -> JSVal -> IO ()
setupState gl program position texCoord imageTexture bayerTexture positionBuffer textureBuffer = do
  void $ gl # "useProgram" $ [glProgram program]
  void $ gl # "bindBuffer" $ (glArrayBuffer, positionBuffer)
  quad <- toJSVal (quadVertices :: [Int])
  quadArray <- new (jsg "Float32Array") quad
  void $ gl # "bufferData" $ (glArrayBuffer, quadArray, glStaticDraw)
  void $ gl # "enableVertexAttribArray" $ [position]
  void $ gl # "vertexAttribPointer" $ (position, 2 :: Int, glFloat, False, 0 :: Int, 0 :: Int)
  void $ gl # "bindBuffer" $ (glArrayBuffer, textureBuffer)
  void $ gl # "enableVertexAttribArray" $ [texCoord]
  void $ gl # "activeTexture" $ [glTexture1]
  void $ gl # "bindTexture" $ (glTexture2D, bayerTexture)
  void $ gl # "texParameteri" $ (glTexture2D, glTextureWrapS, glRepeat)
  void $ gl # "texParameteri" $ (glTexture2D, glTextureWrapT, glRepeat)
  void $ gl # "texParameteri" $ (glTexture2D, glTextureMinFilter, glNearest)
  void $ gl # "texParameteri" $ (glTexture2D, glTextureMagFilter, glNearest)
  bayer <- toJSVal (bayerMatrix :: [Int])
  bayerArray <- new (jsg "Uint8Array") bayer
  texImage2DWith gl glTexture2D 0 glLuminance 4 4 0 glLuminance glUnsignedByte bayerArray
  uniform1i gl program "u_bayer" 1
  void $ gl # "activeTexture" $ [glTexture0]
  void $ gl # "bindTexture" $ (glTexture2D, imageTexture)
  void $ gl # "texParameteri" $ (glTexture2D, glTextureWrapS, glClampToEdge)
  void $ gl # "texParameteri" $ (glTexture2D, glTextureWrapT, glClampToEdge)
  void $ gl # "texParameteri" $ (glTexture2D, glTextureMinFilter, glLinear)
  void $ gl # "texParameteri" $ (glTexture2D, glTextureMagFilter, glLinear)
  -- Keep the sampler complete while the canvas draws loading noise.
  texImage2DNull gl glTexture2D 0 glRgba 1 1 0 glRgba glUnsignedByte
  uniform1i gl program "u_image" 0
-----------------------------------------------------------------------------
createLive :: IO () -> JSVal -> JSVal -> JSVal -> Resources -> IO Live
createLive schedule root image canvas resources = mdo
  reduceMotion <- prefersReducedMotion
  -- FrameLoop starts hidden too; the first visibility update must arm it.
  state <- newIORef (DitherState 0.0 Nothing False False False False False False)
  resourcesRef <- newIORef (Just resources)
  ink <- newIORef fallbackColor
  scope <- Browser.newScope
  loop <- Browser.frameLoop scope reduceMotion (renderAt live)
  let live = Live
        { liveRoot = root
        , liveImage = image
        , liveCanvas = canvas
        , liveResources = resourcesRef
        , liveReduceMotion = reduceMotion
        , liveState = state
        , liveInk = ink
        , liveScope = scope
        , liveLoop = loop
        , liveRequestWork = schedule
        }
  Browser.own scope $ do
    current <- readIORef state
    writeIORef state current { dsDisposed = True }
    deleteResources resources
  registerResize live
  registerTheme live
  registerImageLoad live
  registerContextLost live
  refreshInk live
  resizeCanvas live
  redrawNow live
  unless reduceMotion (startLoop live)
  complete <- imageComplete image
  when complete (queueImage live)
  pure live

-- | Delete the GL objects of one acquisition. Separate from the context,
-- which the owning scope releases after this runs.
deleteResources :: Resources -> IO ()
deleteResources Resources {..} = do
  void $ resGl # "deleteTexture" $ [resImageTexture]
  void $ resGl # "deleteTexture" $ [resBayerTexture]
  void $ resGl # "deleteBuffer" $ [resPositionBuffer]
  void $ resGl # "deleteBuffer" $ [resTextureBuffer]
  deleteProgram resGl resProgram
  releaseContext resGl
-----------------------------------------------------------------------------
-- | The ink color only changes with the theme, so it is read once here and
-- refreshed when the theme observer fires -- the original mount forced a
-- style recalculation on every frame.
refreshInk :: Live -> IO ()
refreshInk live = do
  value <- computedStyleValue (liveRoot live) "--dither-ink"
  writeIORef (liveInk live) (ditherColor value)
-----------------------------------------------------------------------------
registerResize :: Live -> IO ()
registerResize live = do
  options <- create
  void $ Browser.observe (liveScope live) "ResizeObserver" (Just (liveRoot live)) options $ \_ -> do
    resizeCanvas live
    redrawNow live
-----------------------------------------------------------------------------
registerTheme :: Live -> IO ()
registerTheme live = do
  document <- jsg "document"
  element <- document ! "documentElement"
  options <- create
  setField options "attributes" True
  void $ Browser.observe (liveScope live) "MutationObserver" (Just element) options $ \_ -> do
    refreshInk live
    timestamp <- performanceNow
    renderAt live timestamp
-----------------------------------------------------------------------------
registerImageLoad :: Live -> IO ()
registerImageLoad live =
  Browser.listen (liveScope live) (liveImage live) "load" False
    (\_ -> queueImage live)
-----------------------------------------------------------------------------
-- | Other canvases hold contexts too, and browsers cap how many can be live.
-- If this one is dropped, show the plain image rather than an empty box.
registerContextLost :: Live -> IO ()
registerContextLost live = do
  Browser.listen (liveScope live) (liveCanvas live) "webglcontextlost" False
    (handleContextLost live)
  Browser.listen (liveScope live) (liveCanvas live) "webglcontextrestored" False
    (\_ -> handleContextRestored live)
-----------------------------------------------------------------------------
handleContextLost :: Live -> JSVal -> IO ()
handleContextLost live event = do
  state <- readIORef (liveState live)
  unless (dsDisposed state) $ do
    -- The browser only attempts automatic restoration when the loss event is
    -- cancelled. Keep the source image visible while the context is away.
    void $ event # "preventDefault" $ ()
    writeIORef (liveState live) state
      { dsLastFrame = 0.0
      , dsRevealStart = Nothing
      , dsLost = True
      , dsUploaded = False
      , dsReady = False
      }
    Frame.cancel (liveLoop live)
    void $ liveRoot live # "removeAttribute" $ ("data-" <> Config.ditherReadyKey)
    void $ liveRoot live # "setAttribute" $
      ("data-" <> Config.ditherFallbackKey, "true" :: MisoString)

-- | Rebuild the resources invalidated by a context loss. The DOM node and its
-- observers remain owned by the same entry, so a restored image does not
-- accumulate listeners or a second registry entry.
handleContextRestored :: Live -> IO ()
handleContextRestored live = do
  state <- readIORef (liveState live)
  when (dsLost state && not (dsDisposed state)) $ do
    prepared <- prepareDitherImage (liveCanvas live)
    case prepared of
      Nothing -> pure ()
      Just resources -> do
        Browser.own (liveScope live) (deleteResources resources)
        writeIORef (liveResources live) (Just resources)
        writeIORef (liveState live) state
          { dsLastFrame = 0.0
          , dsLost = False
          , dsUploaded = False
          , dsReady = False
          }
        void $ liveRoot live # "removeAttribute" $ ("data-" <> Config.ditherFallbackKey)
        refreshInk live
        complete <- imageComplete (liveImage live)
        when complete (queueImage live)
-----------------------------------------------------------------------------
queueImage :: Live -> IO ()
queueImage live = do
  modifyIORef' (liveState live) (\state -> state { dsNeedsUpload = True })
  liveRequestWork live
-----------------------------------------------------------------------------
loadImage :: Live -> IO ()
loadImage live = do
  state <- readIORef (liveState live)
  (width, height) <- imageNaturalSize (liveImage live)
  when (not (dsDisposed state) && not (dsLost state) && width > 0 && height > 0) $ do
    (_, rootHeight) <- elementBounds (liveRoot live)
    when (rootHeight == 0) (setAspectRatio (liveRoot live) width height)
    setAspectRatio (liveCanvas live) width height
    uploadImage live
    resizeCanvas live
    -- The same canvas resolves its noise into the uploaded image.
    redrawNow live
    unless (liveReduceMotion live) (startLoop live)
-----------------------------------------------------------------------------
uploadImage :: Live -> IO ()
uploadImage live = do
  resources <- readIORef (liveResources live)
  forM_ resources $ \Resources {..} -> do
    let gl = resGl
    -- UNPACK_FLIP_Y_WEBGL only applies to the image upload. Setting it before
    -- the typed-array Bayer upload makes WebGL warn in some browsers.
    void $ gl # "pixelStorei" $ (glUnpackFlipY, 1 :: Int)
    void $ gl # "bindTexture" $ (glTexture2D, resImageTexture)
    void $ gl # "texImage2D" $
      (glTexture2D, 0 :: Int, glRgba, glRgba, glUnsignedByte, liveImage live)
    state <- readIORef (liveState live)
    writeIORef (liveState live) state { dsUploaded = True }
-----------------------------------------------------------------------------
resizeCanvas :: Live -> IO ()
resizeCanvas live = do
  (width, height) <- elementBounds (liveRoot live)
  (sourceWidth, sourceHeight) <- imageNaturalSize (liveImage live)
  when (width > 0 && height > 0) $ do
    ratio <- devicePixelRatio
    let layout = ditherLayout DitherLayoutInput
          { dliWidth = width
          , dliHeight = height
          , dliDevicePixelRatio = ratio
          , dliSourceWidth = if sourceWidth > 0 then sourceWidth else width
          , dliSourceHeight = if sourceHeight > 0 then sourceHeight else height
          }
    applyResize live layout
-----------------------------------------------------------------------------
applyResize :: Live -> DitherLayout -> IO ()
applyResize live layout = do
  resources <- readIORef (liveResources live)
  forM_ resources $ \Resources {..} -> do
    let canvas = liveCanvas live
        canvasWidth = dlCanvasWidth layout
        canvasHeight = dlCanvasHeight layout
    width <- int canvas "width"
    height <- int canvas "height"
    when (width /= canvasWidth) (setField canvas "width" canvasWidth)
    when (height /= canvasHeight) (setField canvas "height" canvasHeight)
    style <- canvas ! "style"
    setField style "width" (ms (show (dlCssWidth layout)) <> "px")
    setField style "height" (ms (show (dlCssHeight layout)) <> "px")
    void $ resGl # "viewport" $ (0 :: Int, 0 :: Int, canvasWidth, canvasHeight)
    void $ resGl # "uniform2f" $
      (resResolution, fromIntegral canvasWidth :: Double, fromIntegral canvasHeight :: Double)
    void $ resGl # "bindBuffer" $ (glArrayBuffer, resTextureBuffer)
    coordinates <- toJSVal (dlTextureCoordinates layout)
    coordinateArray <- new (jsg "Float32Array") coordinates
    void $ resGl # "bufferData" $ (glArrayBuffer, coordinateArray, glStaticDraw)
    void $ resGl # "vertexAttribPointer" $
      (resTexCoordAt, 2 :: Int, glFloat, False, 0 :: Int, 0 :: Int)
-----------------------------------------------------------------------------
-- | Draw noise before upload and the resolving image afterward. Resizing
-- clears the backing store, so both phases use the same redraw path.
redrawNow :: Live -> IO ()
redrawNow live = do
  state <- readIORef (liveState live)
  (width, height) <- elementBounds (liveRoot live)
  when ( not (dsDisposed state)
      && not (dsLost state)
      && width > 0
      && height > 0
      ) $ do
    timestamp <- performanceNow
    ink <- readIORef (liveInk live)
    resources <- readIORef (liveResources live)
    forM_ resources $ \value -> do
      let started = case dsRevealStart state of
            Nothing | dsUploaded state && dsVisible state -> Just timestamp
            previous -> previous
          next = state { dsLastFrame = timestamp, dsReady = True, dsRevealStart = started }
      let time = if liveReduceMotion live then 0.0 else timestamp / 1000.0
      drawFrame value time (revealProgress live next timestamp) ink
      writeIORef (liveState live) next
      -- Reveal the canvas on its first successful noise or image draw.
      unless (dsReady state) $
        void $ liveRoot live # "setAttribute" $
          ("data-" <> Config.ditherReadyKey, "true" :: MisoString)
-----------------------------------------------------------------------------
-- | The loop callback. Drawing is gated to ~20fps; under reduced motion the
-- loop is on-demand, so each invalidation draws exactly one frame.
renderAt :: Live -> Double -> IO ()
renderAt live timestamp = do
  state <- readIORef (liveState live)
  when (not (dsDisposed state) && not (dsLost state) && dsReady state) $
    when (shouldDrawFrame (liveReduceMotion live) timestamp (dsLastFrame state)) $ do
      writeIORef (liveState live) state { dsLastFrame = timestamp }
      ink <- readIORef (liveInk live)
      resources <- readIORef (liveResources live)
      let time = if liveReduceMotion live then 0.0 else timestamp / 1000.0
      forM_ resources $ \value ->
        drawFrame value time (revealProgress live state timestamp) ink
-----------------------------------------------------------------------------
-- Off-screen initialization keeps the noise intact until the image is seen.
revealProgress :: Live -> DitherState -> Double -> Double
revealProgress live state timestamp
  | not (dsUploaded state) = 0.0
  | liveReduceMotion live = 1.0
  | otherwise = maybe 0.0 (\started -> min 1.0 ((timestamp - started) / 900.0)) (dsRevealStart state)
-----------------------------------------------------------------------------
drawFrame :: Resources -> Double -> Double -> Rgb -> IO ()
drawFrame Resources {..} time reveal ink = do
  void $ resGl # "useProgram" $ [glProgram resProgram]
  void $ resGl # "uniform1f" $ (resTime, time)
  void $ resGl # "uniform1f" $ (resReveal, reveal)
  void $ resGl # "uniform3f" $ (resInk, rgbRed ink, rgbGreen ink, rgbBlue ink)
  void $ resGl # "drawArrays" $ (glTriangleStrip, 0 :: Int, 4 :: Int)
-----------------------------------------------------------------------------
startLoop :: Live -> IO ()
startLoop = Frame.invalidate . liveLoop
-----------------------------------------------------------------------------
-- | Release one instance: its scope marks the state disposed, stops the loop,
-- drops listeners and observers, and deletes the GL resources and context.
disposeLive :: Live -> IO ()
disposeLive live = do
  Browser.disposeScope (liveScope live)
  writeIORef (liveResources live) Nothing
-----------------------------------------------------------------------------
uniform1i :: JSVal -> GlProgram -> MisoString -> Int -> IO ()
uniform1i gl program name value = do
  location <- uniformLocation gl program name
  void $ gl # "uniform1i" $ (location, value)
-----------------------------------------------------------------------------
elementBounds :: JSVal -> IO (Double, Double)
elementBounds element = do
  rect <- element # "getBoundingClientRect" $ ()
  width <- number rect "width"
  height <- number rect "height"
  pure (width, height)
-----------------------------------------------------------------------------
imageNaturalSize :: JSVal -> IO (Double, Double)
imageNaturalSize image = do
  width <- number image "naturalWidth"
  height <- number image "naturalHeight"
  pure (width, height)
-----------------------------------------------------------------------------
imageComplete :: JSVal -> IO Bool
imageComplete image = do
  value <- image ! "complete"
  fromJSValUnchecked value
-----------------------------------------------------------------------------
devicePixelRatio :: IO Double
devicePixelRatio = do
  window <- jsg "window"
  number window "devicePixelRatio"
-----------------------------------------------------------------------------
computedStyleValue :: JSVal -> MisoString -> IO MisoString
computedStyleValue element property = do
  window <- jsg "window"
  style <- window # "getComputedStyle" $ [element]
  value <- style # "getPropertyValue" $ (property :: MisoString)
  fromJSValUnchecked value
-----------------------------------------------------------------------------
-- | The natural size as a CSS @aspect-ratio@, so a cover with no height yet
-- reserves the right box before the texture arrives.
setAspectRatio :: JSVal -> Double -> Double -> IO ()
setAspectRatio element width height = do
  style <- element ! "style"
  setField style "aspectRatio" (ms (show width) <> " / " <> ms (show height))
-----------------------------------------------------------------------------
unlessM :: IO Bool -> IO () -> IO ()
unlessM condition action = condition >>= \result -> unless result action
