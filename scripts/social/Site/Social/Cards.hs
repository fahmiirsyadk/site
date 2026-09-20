{-# LANGUAGE OverloadedStrings #-}

-- | Generate the checked-in social cards and their native/static metadata.
--
-- This is the native counterpart of the content compiler: it reads the same
-- frontmatter through 'compilePost', validates every local asset with the
-- pinned ImageMagick, renders the SVG template with ImageMagick, and writes
-- the generated module the application imports.  Run it with @make social@
-- (or as part of @make content@).
module Site.Social.Cards
  ( generate
  , loadSources
  , resolveLocalAsset
  , coverMarkup
  , ditherRgba
  , Field (..)
  , Asset (..)
  , Resolved (..)
  , Source (..)
  , SocialError (..)
  , Paths (..)
  , defaultPaths
  ) where

import           Control.Exception (Exception, finally, throwIO)
import           Control.Monad (forM_, unless, when)
import           Data.Bits (shiftL, shiftR, xor, (.&.))
import qualified Data.ByteString as BS
import qualified Data.ByteString.Lazy as BL
import           Data.Char (toLower)
import           Data.List (isPrefixOf, isSuffixOf, sort, sortOn)
import qualified Data.Map.Strict as Map
import           Data.Maybe (fromMaybe)
import           Numeric (showHex)
import qualified Data.Set as Set
import qualified Data.Text as T
import qualified Data.Text.Encoding as TE
import           Data.Text (Text)
import           Data.Time (UTCTime)
import           Data.Word (Word8, Word64)
import           System.Directory
                 ( canonicalizePath
                 , createDirectoryIfMissing
                 , doesDirectoryExist
                 , doesFileExist
                 , getFileSize
                 , getModificationTime
                 , getTemporaryDirectory
                 , listDirectory
                 , removeFile
                 , removePathForcibly
                 )
import           System.Exit (ExitCode (..))
import           System.FilePath
                 ( addTrailingPathSeparator
                 , normalise
                 , takeBaseName
                 , takeDirectory
                 , takeExtension
                 , (<.>)
                 , (</>)
                 )
import           System.IO (hClose, openTempFile)
import           System.Process (readProcess, readProcessWithExitCode)
import           Text.Read (readMaybe)

import           Data.Aeson (Value, encode, object, (.=))
import           Site.Content.Compiler.Frontmatter (compilePost)
import           Site.Content.Types (Post (..), PublicationStatus (..))
import           Site.Section (Section (..))

--------------------------------------------------------------------------------
width :: Int
width = 1200

height :: Int
height = 630

cardMime :: Text
cardMime = "image/png"

defaultTitle :: Text
defaultTitle = "Faah"

--------------------------------------------------------------------------------
-- | A generation failure with a message meant for a human.
newtype SocialError = SocialError String
  deriving (Show)

instance Exception SocialError

failWith :: String -> IO a
failWith = throwIO . SocialError

--------------------------------------------------------------------------------
-- | Repository locations, relative to the process working directory (the
-- repository root when run through the Makefile).
data Paths = Paths
  { contentDirectory   :: FilePath
  , staticDirectory    :: FilePath
  , socialDirectory    :: FilePath
  , templateFile       :: FilePath
  , generatedModule    :: FilePath
  , stampFile          :: FilePath
  }

defaultPaths :: Paths
defaultPaths = Paths
  { contentDirectory = "content"
  , staticDirectory  = "static"
  , socialDirectory  = "static" </> "assets" </> "social"
  , templateFile     = "scripts" </> "social" </> "card.svg"
  , generatedModule  = "generated" </> "Site" </> "Social" </> "Generated.hs"
  , stampFile        = "generated" </> ".social.stamp"
  }

--------------------------------------------------------------------------------
-- | Which frontmatter field is being resolved.  @ogImage@ carries the extra
-- still-image and non-video restrictions that @banner@ does not.
data Field = Banner | OgImage
  deriving (Eq, Show)

fieldName :: Field -> String
fieldName Banner = "banner"
fieldName OgImage = "ogImage"

-- | A validated local image with real dimensions.
data Asset = Asset
  { assetPath   :: Text
  , assetWidth  :: Int
  , assetHeight :: Int
  , assetMime   :: Text
  , assetAlt    :: Text
  } deriving (Eq, Ord, Show)

-- | The outcome of resolving one frontmatter asset reference.
data Resolved
  = Remote
      { resolvedPath :: Text
      }
  | LocalImage
      { resolvedPath     :: Text
      , resolvedAbsolute :: FilePath
      , resolvedWidth    :: Int
      , resolvedHeight   :: Int
      , resolvedMime     :: Text
      , resolvedAnimated :: Bool
      }
  | LocalVideo
      { resolvedPath     :: Text
      , resolvedAbsolute :: FilePath
      , resolvedMime     :: Text
      }
  deriving (Show)

localPath :: Resolved -> Maybe FilePath
localPath (LocalImage _ absolute _ _ _ _) = Just absolute
localPath (LocalVideo _ absolute _) = Just absolute
localPath (Remote _) = Nothing

stillAsset :: Resolved -> Maybe (Text, Int, Int, Text)
stillAsset (LocalImage path _ w h mime False) = Just (path, w, h, mime)
stillAsset _ = Nothing

--------------------------------------------------------------------------------
-- | One parsed content file.
data Source = Source
  { sourcePath    :: FilePath
  , sourceTitle   :: Text
  , sourceSlug    :: Text
  , sourceSection :: Section
  , sourceStatus  :: PublicationStatus
  , sourceBanner  :: Text
  , sourceOgImage :: Text
  , sourceContent :: BS.ByteString
  } deriving (Show)

-- | One published post, ready to render.
data PostCard = PostCard
  { cardSection :: Section
  , cardSlug    :: Text
  , cardTitle   :: Text
  , cardBanner  :: Maybe Resolved
  , cardAsset   :: Asset
  , cardOgImage :: Maybe Asset
  }

--------------------------------------------------------------------------------
-- | Read and compile every @content/*.md@ file.  Frontmatter validation and
-- slug grammar stay owned by 'compilePost'.
loadSources :: IO [Source]
loadSources = do
  let directory = contentDirectory defaultPaths
  names <- sort <$> listDirectory directory
  mapM (compileOne directory) (filter (".md" `isSuffixOf`) names)
  where
    compileOne directory name = do
      let file = directory </> name
      bytes <- BS.readFile file
      post <- either (failWith) pure (compilePost file (TE.decodeUtf8 bytes))
      pure Source
        { sourcePath    = file
        , sourceTitle   = postTitle post
        , sourceSlug    = postSlug post
        , sourceSection = postSection post
        , sourceStatus  = postStatus post
        , sourceBanner  = postBanner post
        , sourceOgImage = postOgImage post
        , sourceContent = bytes
        }

--------------------------------------------------------------------------------
-- | Resolve one asset reference, rejecting anything that could leave the
-- static root or become an unsafe social image.
resolveLocalAsset :: FilePath -> Field -> Text -> IO (Maybe Resolved)
resolveLocalAsset file field value
  | T.null value = pure Nothing
  | isHttp value = do
      when (field == OgImage && isVideoPath value) $
        failWith (file <> ": " <> fieldName field <> " cannot reference an mp4 social image")
      pure (Just Remote { resolvedPath = value })
  | not (T.isPrefixOf "/assets/" value) || T.any (`elem` ("?#" :: String)) value =
      failWith (file <> ": " <> fieldName field <> " must be a local /assets/ path or an https URL")
  | otherwise = do
      let root = staticDirectory defaultPaths
          normalizedAsset = normalise (root </> T.unpack (T.drop 1 value))
      when (not (within root normalizedAsset)) $
        failWith (file <> ": " <> fieldName field <> " escapes the static assets root: " <> T.unpack value)
      exists <- doesFileExist normalizedAsset
      unless exists $
        failWith (file <> ": " <> fieldName field <> " does not exist: " <> T.unpack value)
      realAsset <- canonicalizePath normalizedAsset
      staticReal <- canonicalizePath root
      when (not (within staticReal realAsset)) $
        failWith (file <> ": " <> fieldName field <> " escapes the static assets root through a symlink: " <> T.unpack value)
      let extension = map toLower (drop 1 (takeExtension realAsset))
      if extension == "mp4"
        then do
          when (field == OgImage) $
            failWith (file <> ": " <> fieldName field <> " cannot be an mp4 social image: " <> T.unpack value)
          output <- readProcess "file" ["--brief", "--mime-type", realAsset] ""
          let mime = T.strip (T.pack output)
          unless (T.isPrefixOf "video/mp4" mime) $
            failWith (file <> ": banner is named mp4 but has type " <> T.unpack mime)
          pure (Just LocalVideo { resolvedPath = value, resolvedAbsolute = realAsset, resolvedMime = mime })
        else case Map.lookup extension imageFormats of
          Nothing -> failWith (file <> ": unsupported " <> fieldName field <> " type: " <> T.unpack value)
          Just expected -> do
            output <- readProcess "identify" ["-format", "%m %w %h\n", realAsset] ""
            let frames = filter (not . T.null) (T.lines (T.pack output))
                frame = case frames of
                  (first : _) -> parseFrame first
                  [] -> Nothing
            case frame of
              Just (format, w, h)
                | format == formatName expected && w >= 1 && h >= 1 -> do
                    when (field == OgImage && length frames > 1) $
                      failWith (file <> ": " <> fieldName field <> " must be a still image; "
                                <> T.unpack value <> " has " <> show (length frames) <> " frames")
                    pure (Just LocalImage
                      { resolvedPath = value
                      , resolvedAbsolute = realAsset
                      , resolvedWidth = w
                      , resolvedHeight = h
                      , resolvedMime = formatMime expected
                      , resolvedAnimated = length frames > 1
                      })
              _ -> failWith (file <> ": " <> fieldName field <> " has invalid type or dimensions: "
                             <> T.unpack value <> " (" <> output <> ")")

data Format = Format { formatName :: Text, formatMime :: Text }

imageFormats :: Map.Map String Format
imageFormats = Map.fromList
  [ ("png", Format "png" "image/png")
  , ("jpg", Format "jpeg" "image/jpeg")
  , ("jpeg", Format "jpeg" "image/jpeg")
  , ("gif", Format "gif" "image/gif")
  , ("webp", Format "webp" "image/webp")
  , ("avif", Format "avif" "image/avif")
  ]

parseFrame :: Text -> Maybe (Text, Int, Int)
parseFrame line = case T.words line of
  (format : w : h : _) ->
    case (readMaybe (T.unpack w), readMaybe (T.unpack h)) :: (Maybe Int, Maybe Int) of
      (Just wi, Just hi) -> Just (T.toLower format, wi, hi)
      _ -> Nothing
  _ -> Nothing

-- | True when @child@ is @parent@ or lives beneath it.  Both paths are
-- normalised first; an absolute child with no shared prefix is never inside a
-- relative or different parent.
within :: FilePath -> FilePath -> Bool
within parent child =
  let normalizedParent = normalise parent
      normalizedChild = normalise child
  in normalizedChild == normalizedParent
     || addTrailingPathSeparator normalizedParent `isPrefixOf` normalizedChild

isHttp :: Text -> Bool
isHttp value = let lower = T.toLower value
               in T.isPrefixOf "http://" lower || T.isPrefixOf "https://" lower

isVideoPath :: Text -> Bool
isVideoPath value = ".mp4" `T.isSuffixOf` T.toLower (publicPath value)

publicPath :: Text -> Text
publicPath = T.takeWhile (\c -> c /= '?' && c /= '#')

--------------------------------------------------------------------------------
-- | The card background, built the way the site draws covers: the source is
-- reduced to luminance and thresholded against a 4x4 Bayer matrix in the
-- coral ink.  The browser widget animates the noise; a static card uses one
-- deterministic frame on the paper background.
-- Kept in step with 'Site.Dither.bayerMatrix'.  The native generator cannot
-- import the application library, because that library imports the module this
-- executable writes.
bayerMatrix :: [Int]
bayerMatrix =
  [   0, 192,  48, 240
  , 128,  64, 176, 112
  ,  32, 224,  16, 208
  , 160,  96, 144,  80
  ]

-- | @gray@ is @w * h@ raw 8-bit luminance bytes; the result is RGBA coral ink
-- on transparent paper.
ditherRgba :: Int -> Int -> BS.ByteString -> BS.ByteString
ditherRgba w h gray = BS.pack (concatMap pixel [0 .. h * w - 1])
  where
    pixel index =
      let x = index `mod` w
          y = index `div` w
          source = channel (BS.index gray index)
          horizontal = fraction x w
          vertical = fraction y h
          edge = smoothstep 0 0.08 horizontal
               * smoothstep 0 0.08 (1 - horizontal)
               * smoothstep 0 0.08 vertical
               * smoothstep 0 0.08 (1 - vertical)
          value = 1 + (source - 1) * edge
          threshold = clamp 0.001 0.999
            (fromIntegral (bayerMatrix !! ((y `mod` 4) * 4 + x `mod` 4)) / 255 - 0.1)
          ink = if value >= threshold then 0 else 1 :: Int
      in [255, 75, 38, round (fromIntegral ink * 255 :: Double)]

smoothstep :: Double -> Double -> Double -> Double
smoothstep edge0 edge1 value =
  let t = clamp 0 1 ((value - edge0) / (edge1 - edge0))
  in t * t * (3 - 2 * t)

clamp :: Ord a => a -> a -> a -> a
clamp low high = max low . min high

channel :: Word8 -> Double
channel byte = fromIntegral byte / 255

fraction :: Int -> Int -> Double
fraction value total = fromIntegral value / fromIntegral total

-- | The @<image>@ element that embeds the dithered cover, or the procedural
-- fallback when the post has no still local banner.
coverMarkup :: FilePath -> Maybe Resolved -> IO Text
coverMarkup tempDirectory cover = do
  bytes <- case cover of
    Just image@(LocalImage {}) | not (resolvedAnimated image) ->
      ditherCover tempDirectory image
    _ -> defaultCover tempDirectory
  pure $ T.concat
    [ "<image x=\"0\" y=\"0\" width=\"", tshow width
    , "\" height=\"", tshow height
    , "\" preserveAspectRatio=\"xMidYMid slice\" href=\"data:image/png;base64,"
    , base64Text bytes
    , "\" />"
    ]

-- | Dither a source file after cropping it to the card dimensions.
ditherCover :: FilePath -> Resolved -> IO BS.ByteString
ditherCover tempDirectory image = do
  gray <- coverGray tempDirectory "cover.gray"
    [ resolvedAbsolute image
    , "-resize", coverGeometry <> "^"
    , "-gravity", "center"
    , "-extent", coverGeometry
    ]
  ditheredPng tempDirectory "cover" gray

-- | A radial ramp for the site-wide card and any post without a still cover.
defaultCover :: FilePath -> IO BS.ByteString
defaultCover tempDirectory = do
  gray <- coverGray tempDirectory "default.gray"
    ["-size", coverGeometry, "radial-gradient:black-white"]
  ditheredPng tempDirectory "default-cover" gray

coverGeometry :: String
coverGeometry = show width <> "x" <> show height

coverGray :: FilePath -> String -> [String] -> IO BS.ByteString
coverGray tempDirectory name source = do
  let grayPath = tempDirectory </> name
  runConvert (source <> ["-colorspace", "Gray", "-depth", "8", "gray:" <> grayPath])
  gray <- BS.readFile grayPath
  when (BS.length gray /= width * height) $
    failWith ("dithered cover had unexpected size: " <> show (BS.length gray))
  pure gray

ditheredPng :: FilePath -> String -> BS.ByteString -> IO BS.ByteString
ditheredPng tempDirectory stem gray = do
  let rgbaPath = tempDirectory </> (stem <> ".rgba")
      pngPath = tempDirectory </> (stem <> ".png")
  BS.writeFile rgbaPath (ditherRgba width height gray)
  runConvert ["-size", coverGeometry, "-depth", "8", "rgba:" <> rgbaPath, pngPath]
  BS.readFile pngPath

runConvert :: [String] -> IO ()
runConvert args = do
  (code, _, err) <- readProcessWithExitCode "convert" args ""
  when (code /= ExitSuccess) $ failWith ("ImageMagick failed: " <> err)

base64Text :: BS.ByteString -> Text
base64Text = T.pack . go . BS.unpack
  where
    alphabet :: String
    alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
    index n = alphabet !! fromIntegral (n .&. 63)
    go (a : b : c : rest) =
      let n = (fromIntegral a `shiftL` 16) + (fromIntegral b `shiftL` 8) + fromIntegral c :: Int
      in index (n `shiftR` 18) : index (n `shiftR` 12) : index (n `shiftR` 6) : index n : go rest
    go [a, b] =
      let n = (fromIntegral a `shiftL` 16) + (fromIntegral b `shiftL` 8) :: Int
      in [index (n `shiftR` 18), index (n `shiftR` 12), index (n `shiftR` 6), '=']
    go [a] = let n = fromIntegral a `shiftL` 16 :: Int
             in [index (n `shiftR` 18), index (n `shiftR` 12), '=', '=']
    go [] = []

--------------------------------------------------------------------------------
wrapTitle :: Text -> [Text]
wrapTitle title =
  let words' = T.words title
      initial = if null words' then ["Faah"] else words'
      (complete, lastLine) = foldl step ([], "") initial
      allLines = if T.null lastLine then complete else complete ++ [lastLine]
  in if length allLines <= 4
       then allLines
       else let kept = take 4 allLines
                finalLine = T.stripEnd (T.take 19 (kept !! 3)) <> "\8230"
            in take 3 kept ++ [finalLine]
  where
    step (complete, current) word =
      let candidate = if T.null current then word else current <> " " <> word
      in if not (T.null current) && T.length candidate > 25
           then (complete ++ [current], word)
           else (complete, candidate)

titleMarkup :: Text -> Text
titleMarkup title = T.intercalate "\n "
  [ "<text x=\"600\" y=\"" <> tshow (firstBaseline + index * lineHeight)
    <> "\">"
    <> xmlEscape line <> "</text>"
  | (index, line) <- zip [0 :: Int ..] titleLines
  ]
  where
    titleLines = wrapTitle title
    lineHeight = 108 :: Int
    firstBaseline = 360 - ((length titleLines - 1) * lineHeight `div` 2)

xmlEscape :: Text -> Text
xmlEscape = T.replace "'" "&apos;"
          . T.replace "\"" "&quot;"
          . T.replace ">" "&gt;"
          . T.replace "<" "&lt;"
          . T.replace "&" "&amp;"

renderSvg :: Text -> Text -> Text -> Text
renderSvg template title cover =
  T.replace "{{COVER}}" cover
    (T.replace "{{TITLE_LINES}}" (titleMarkup title)
      template)

renderCardSvg :: FilePath -> Text -> Text -> Maybe Resolved -> IO Text
renderCardSvg tempDirectory template title cover = do
  coverText <- coverMarkup tempDirectory cover
  pure (renderSvg template title coverText)

--------------------------------------------------------------------------------
generate :: IO ()
generate = do
  template <- readFileUtf8 (templateFile defaultPaths)
  unless (all (`T.isInfixOf` template) ["{{TITLE_LINES}}", "{{COVER}}"]) $
    failWith "card.svg is missing a required placeholder"
  sources <- loadSources
  checkDuplicates sources
  resolved <- mapM resolvePair sources
  let postCards = publishedCards sources resolved
      localAssets = sortOn assetPath (Map.elems (sourceAssets sources resolved))
      defaultAsset = Asset
        { assetPath = "/assets/social/default.png"
        , assetWidth = width
        , assetHeight = height
        , assetMime = cardMime
        , assetAlt = "Faah"
        }
      expectedOutputs =
        (socialDirectory defaultPaths </> "default.png")
        : map cardOutput postCards
        ++ [ socialDirectory defaultPaths </> "manifest.json"
           , generatedModule defaultPaths
           ]
  outputsExist <- and <$> mapM doesFileExist expectedOutputs
  stamp <- computeStamp template sources resolved
  previous <- readFileUtf8Maybe (stampFile defaultPaths)
  if previous == Just stamp && outputsExist
    then putStrLn "social cards: up to date"
    else do
      renderAll template postCards localAssets defaultAsset
      writeTextIfChanged (stampFile defaultPaths) stamp
      putStrLn ("social cards: generated default and " <> show (length postCards) <> " published post card(s)")

--------------------------------------------------------------------------------
-- | A card's generated output path.
cardOutput :: PostCard -> FilePath
cardOutput card = socialDirectory defaultPaths </> sectionText (cardSection card)
                  </> T.unpack (cardSlug card) <> ".png"

titleOf :: Source -> Text
titleOf source = if T.null (sourceTitle source) then sourceSlug source else sourceTitle source

sectionText :: Section -> String
sectionText Thought = "thought"
sectionText Lab = "lab"

altFor :: Text -> Text
altFor title = if T.null title then "Faah" else title <> " \8212 Faah"

resolvePair :: Source -> IO (Maybe Resolved, Maybe Resolved)
resolvePair source = do
  banner <- resolveLocalAsset (sourcePath source) Banner (sourceBanner source)
  ogImage <- resolveLocalAsset (sourcePath source) OgImage (sourceOgImage source)
  pure (banner, ogImage)

checkDuplicates :: [Source] -> IO ()
checkDuplicates sources =
  case [key | (key, count) <- Map.toList counts, count > 1] of
    [] -> pure ()
    (key : _) -> failWith ("duplicate social route " <> T.unpack key)
  where
    counts = Map.fromListWith (+) [(sectionKey source, 1 :: Int) | source <- sources]
    sectionKey source = T.pack (sectionText (sourceSection source)) <> "/" <> sourceSlug source

sourceAssets :: [Source] -> [(Maybe Resolved, Maybe Resolved)] -> Map.Map Text Asset
sourceAssets sources resolved = Map.fromListWith (\_ old -> old)
  [ (path, Asset path w h mime (altFor (titleOf source)))
  | (source, (banner, ogImage)) <- zip sources resolved
  , value <- [banner, ogImage]
  , Just (path, w, h, mime) <- [maybe Nothing stillAsset value]
  ]

publishedCards :: [Source] -> [(Maybe Resolved, Maybe Resolved)] -> [PostCard]
publishedCards sources resolved = sortOn cardKey
  [ PostCard
      { cardSection = sourceSection source
      , cardSlug = sourceSlug source
      , cardTitle = titleOf source
      , cardBanner = banner
      , cardAsset = Asset
          { assetPath = "/assets/social/" <> T.pack (sectionText (sourceSection source))
                        <> "/" <> sourceSlug source <> ".png"
          , assetWidth = width
          , assetHeight = height
          , assetMime = cardMime
          , assetAlt = altFor (titleOf source)
          }
      , cardOgImage = case ogImage of
          Just (LocalImage path _ w h mime _) -> Just (Asset path w h mime (altFor (titleOf source)))
          _ -> Nothing
      }
  | (source, (banner, ogImage)) <- zip sources resolved
  , sourceStatus source == Published
  ]
  where
    cardKey card = T.pack (sectionText (cardSection card)) <> "/" <> cardSlug card

--------------------------------------------------------------------------------
renderAll :: Text -> [PostCard] -> [Asset] -> Asset -> IO ()
renderAll template postCards localAssets defaultAsset =
  withTempDirectory $ \tmp -> do
    createDirectoryIfMissing True (socialDirectory defaultPaths)
    let defaultRendered = tmp </> "default-card.png"
    defaultSvg <- renderCardSvg tmp template defaultTitle Nothing
    renderPng defaultSvg defaultRendered
    writeBinaryIfChanged (socialDirectory defaultPaths </> "default.png") defaultRendered
    forM_ postCards $ \card -> do
      let section = sectionText (cardSection card)
          outputDirectory = socialDirectory defaultPaths </> section
      createDirectoryIfMissing True outputDirectory
      let rendered = tmp </> (section <> "-" <> T.unpack (cardSlug card) <> ".png")
      svg <- renderCardSvg tmp template (cardTitle card) (cardBanner card)
      renderPng svg rendered
      writeBinaryIfChanged (cardOutput card) rendered
    removeStaleCards postCards
    writeTextIfChanged (socialDirectory defaultPaths </> "manifest.json")
      (renderManifest defaultAsset localAssets postCards)
    createDirectoryIfMissing True (takeDirectory (generatedModule defaultPaths))
    writeTextIfChanged (generatedModule defaultPaths)
      (renderHaskell defaultAsset localAssets postCards)
renderPng :: Text -> FilePath -> IO ()
renderPng svg output = do
  let svgPath = takeDirectory output </> (takeBaseName output <.> "svg")
  BS.writeFile svgPath (TE.encodeUtf8 svg)
  (code, _, err) <- readProcessWithExitCode "convert"
    [ "-background", "none"
    , svgPath
    , "-resize", coverGeometry <> "!"
    , "-strip"
    , "-define", "png:exclude-chunk=date,time"
    , output
    ] ""
  when (code /= ExitSuccess) $
    failWith ("ImageMagick convert failed for " <> output <> ": " <> err)
  identified <- readProcess "identify" ["-format", "%m %w %h", output] ""
  case words identified of
    (format : w : h : _) | map toLower format == "png" ->
      case (readMaybe w, readMaybe h) :: (Maybe Int, Maybe Int) of
        (Just wi, Just hi) | wi == width && hi == height -> pure ()
        _ -> failWith ("generated card has unexpected dimensions: " <> output <> " (" <> identified <> ")")
    _ -> failWith ("generated card has unexpected type or dimensions: " <> output <> " (" <> identified <> ")")

removeStaleCards :: [PostCard] -> IO ()
removeStaleCards postCards =
  forM_ ["thought", "lab"] $ \section -> do
    let directory = socialDirectory defaultPaths </> section
    present <- doesDirectoryExist directory
    when present $ do
      files <- listDirectory directory
      forM_ files $ \file ->
        when (".png" `isSuffixOf` file && not (Set.member (section <> "/" <> file) expected)) $
          removeFile (directory </> file)
  where
    expected = Set.fromList
      [ sectionText (cardSection card) <> "/" <> T.unpack (cardSlug card) <> ".png"
      | card <- postCards
      ]

withTempDirectory :: (FilePath -> IO a) -> IO a
withTempDirectory action = do
  root <- getTemporaryDirectory
  (directory, handle) <- openTempFile root "faah-social"
  hClose handle
  removeFile directory
  createDirectoryIfMissing True directory
  action directory `finally` removePathForcibly directory

--------------------------------------------------------------------------------
assetValue :: Asset -> Value
assetValue asset = object
  [ "path" .= assetPath asset
  , "width" .= assetWidth asset
  , "height" .= assetHeight asset
  , "mime" .= assetMime asset
  , "alt" .= assetAlt asset
  ]

renderManifest :: Asset -> [Asset] -> [PostCard] -> Text
renderManifest defaultAsset localAssets postCards = TE.decodeUtf8 (BL.toStrict (encode (object
  [ "version" .= (1 :: Int)
  , "width" .= width
  , "height" .= height
  , "mime" .= cardMime
  , "default" .= assetValue defaultAsset
  , "posts" .= map postValue postCards
  , "localImages" .= map assetValue localAssets
  ])))
  where
    postValue card = object
      [ "section" .= T.pack (sectionText (cardSection card))
      , "slug" .= cardSlug card
      , "card" .= assetValue (cardAsset card)
      , "ogImage" .= fmap assetValue (cardOgImage card)
      ]

--------------------------------------------------------------------------------
renderHaskell :: Asset -> [Asset] -> [PostCard] -> Text
renderHaskell defaultAsset localAssets postCards = T.unlines
  ( header
    <> assetRecord defaultBinding defaultAsset
    <> [ "defaultSocialImage :: SocialAsset"
       , "defaultSocialImage = defaultAsset"
       , ""
       ]
    <> concatMap (uncurry assetRecord) otherBindings
    <> concatMap (\(index, card) -> postRecord bindingFor index card) (zip [0 :: Int ..] postCards)
    <> [ "socialImages :: [SocialImage]"
       , "socialImages = [" <> T.intercalate ", " (map postBinding [0 :: Int .. length postCards - 1]) <> "]"
       , ""
       , routeLookup
       , "localImages :: [SocialAsset]"
       , "localImages = [" <> T.intercalate ", " localBindings <> "]"
       , ""
       , localLookup
       , ""
       ]
  )
  where
    entries =
      [(Just "defaultAsset", defaultAsset)]
      <> [(Nothing, asset) | asset <- localAssets]
      <> concat
        [ (Just (postBinding index <> "Card"), cardAsset card)
          : [(Just (postBinding index <> "OgImage"), image) | Just image <- [cardOgImage card]]
        | (index, card) <- zip [0 :: Int ..] postCards
        ]
    (bindingFor, ordered) = assignBindings entries
    defaultBinding = bindingFor Map.! defaultAsset
    nameOf asset = bindingFor Map.! asset
    otherBindings = filter ((/= defaultBinding) . fst) ordered
    localBindings = map nameOf localAssets
    postBinding index = "post" <> tshow index

    routeLookup
      | null postCards = T.unlines
          [ "socialImageForRoute :: Section -> Text -> Maybe SocialImage"
          , "socialImageForRoute _ _ = Nothing"
          ]
      | otherwise = T.unlines
          [ "socialImageForRoute :: Section -> Text -> Maybe SocialImage"
          , "socialImageForRoute section slug = find matches socialImages"
          , "  where"
          , "    matches image = socialImageSection image == section && socialImageSlug image == slug"
          ]

    localLookup
      | null localAssets = T.unlines
          [ "socialImageForPath :: Text -> Maybe SocialAsset"
          , "socialImageForPath _ = Nothing"
          ]
      | otherwise = T.unlines
          ([ "socialImageForPath :: Text -> Maybe SocialAsset"
           , "socialImageForPath path = case path of"
           ]
           <> [ "  " <> haskellString (assetPath asset) <> " -> Just " <> name
              | (asset, name) <- zip localAssets localBindings
              ]
           <> ["  _ -> Nothing"])

    header =
      [ "-- | Generated by the native social generator (`make content`)."
      , "-- Do not edit by hand."
      , "{-# LANGUAGE OverloadedStrings #-}"
      , "module Site.Social.Generated"
      , "  ( SocialAsset (..)"
      , "  , SocialImage (..)"
      , "  , defaultSocialImage"
      , "  , socialImages"
      , "  , socialImageForRoute"
      , "  , localImages"
      , "  , socialImageForPath"
      , "  ) where"
      , ""
      , "import Data.List (find)"
      , "import Data.Text (Text)"
      , "import Site.Section (Section (..))"
      , ""
      , "data SocialAsset = SocialAsset"
      , "  { socialAssetPath :: Text"
      , "  , socialAssetWidth :: Int"
      , "  , socialAssetHeight :: Int"
      , "  , socialAssetMime :: Text"
      , "  , socialAssetAlt :: Text"
      , "  } deriving (Eq, Show)"
      , ""
      , "data SocialImage = SocialImage"
      , "  { socialImageSection :: Section"
      , "  , socialImageSlug :: Text"
      , "  , socialImageCard :: SocialAsset"
      , "  , socialImageOgImage :: Maybe SocialAsset"
      , "  } deriving (Eq, Show)"
      , ""
      ]

assignBindings :: [(Maybe Text, Asset)] -> (Map.Map Asset Text, [(Text, Asset)])
assignBindings = go Map.empty []
  where
    go bindings ordered [] = (bindings, reverse ordered)
    go bindings ordered ((preferred, asset) : rest)
      | Map.member asset bindings = go bindings ordered rest
      | otherwise =
          let name = fromMaybe ("asset" <> tshow (Map.size bindings)) preferred
          in go (Map.insert asset name bindings) ((name, asset) : ordered) rest

assetRecord :: Text -> Asset -> [Text]
assetRecord name asset =
  [ name <> " :: SocialAsset"
  , name <> " = SocialAsset"
  , "  { socialAssetPath = " <> haskellString (assetPath asset)
  , "  , socialAssetWidth = " <> tshow (assetWidth asset)
  , "  , socialAssetHeight = " <> tshow (assetHeight asset)
  , "  , socialAssetMime = " <> haskellString (assetMime asset)
  , "  , socialAssetAlt = " <> haskellString (assetAlt asset)
  , "  }"
  , ""
  ]

postRecord :: Map.Map Asset Text -> Int -> PostCard -> [Text]
postRecord bindings index card =
  [ binding <> " :: SocialImage"
  , binding <> " = SocialImage"
  , "  { socialImageSection = " <> sectionLiteral (cardSection card)
  , "  , socialImageSlug = " <> haskellString (cardSlug card)
  , "  , socialImageCard = " <> lookupName (cardAsset card)
  , "  , socialImageOgImage = " <> maybe "Nothing" ("Just " <>) ogName
  , "  }"
  , ""
  ]
  where
    binding = "post" <> tshow index
    lookupName asset = fromMaybe binding (Map.lookup asset bindings)
    ogName = cardOgImage card >>= (`Map.lookup` bindings)

sectionLiteral :: Section -> Text
sectionLiteral Thought = "Thought"
sectionLiteral Lab = "Lab"

--------------------------------------------------------------------------------
haskellString :: Text -> Text
haskellString value = "\"" <> T.concatMap escape value <> "\""
  where
    escape character
      | character == '\\' = "\\\\"
      | character == '"' = "\\\""
      | character == '\n' = "\\n"
      | character == '\r' = "\\r"
      | character == '\t' = "\\t"
      | character == '\b' = "\\b"
      | character == '\f' = "\\f"
      | character < '\x20' || character == '\x7f' =
          "\\x" <> T.pack (showHex (fromEnum character) "") <> "\\&"
      | otherwise = T.singleton character

tshow :: Show a => a -> Text
tshow = T.pack . show

--------------------------------------------------------------------------------
computeStamp :: Text -> [Source] -> [(Maybe Resolved, Maybe Resolved)] -> IO Text
computeStamp template sources resolved = do
  assetFingerprints <- mapM fingerprint (sort (Set.toList localAbsolutePaths))
  generatorFingerprints <- mapM fingerprint generatorSources
  let pieces = TE.encodeUtf8 template
             : concatMap sourcePieces sources
             ++ concat assetFingerprints
             ++ concat generatorFingerprints
  pure (T.pack (showHex (fnv1a pieces) ""))
  where
    sourcePieces source =
      [ TE.encodeUtf8 (T.pack (sourcePath source))
      , sourceContent source
      ]
    -- A change to the generator itself must also invalidate the stamp, or an
    -- edit to the card layout would report "up to date" and never re-render.
    generatorSources =
      [ "scripts" </> "social" </> "Site" </> "Social" </> "Cards.hs"
      , "scripts" </> "social" </> "Generate.hs"
      ]
    localAbsolutePaths = Set.fromList
      [ path
      | (banner, ogImage) <- resolved
      , value <- [banner, ogImage]
      , Just path <- [value >>= localPath]
      ]
    fingerprint path = do
      exists <- doesFileExist path
      if not exists
        then pure []
        else do
          size <- getFileSize path
          modified <- getModificationTime path
          pure
            [ TE.encodeUtf8 (T.pack path)
            , TE.encodeUtf8 (T.pack (show size))
            , TE.encodeUtf8 (T.pack (show (modified :: UTCTime)))
            ]

fnv1a :: [BS.ByteString] -> Word64
fnv1a = foldl step 0xcbf29ce484222325
  where
    step hash bytes = BS.foldl' mix hash bytes
    mix hash byte = (hash `xor` fromIntegral byte) * 0x100000001b3

--------------------------------------------------------------------------------
readFileUtf8 :: FilePath -> IO Text
readFileUtf8 path = TE.decodeUtf8 <$> BS.readFile path

readFileUtf8Maybe :: FilePath -> IO (Maybe Text)
readFileUtf8Maybe path = do
  exists <- doesFileExist path
  if exists then Just <$> readFileUtf8 path else pure Nothing

writeTextIfChanged :: FilePath -> Text -> IO ()
writeTextIfChanged path value = do
  createDirectoryIfMissing True (takeDirectory path)
  exists <- doesFileExist path
  unchanged <- if exists then (== value) <$> readFileUtf8 path else pure False
  unless unchanged (BS.writeFile path (TE.encodeUtf8 value))

writeBinaryIfChanged :: FilePath -> FilePath -> IO ()
writeBinaryIfChanged path source = do
  createDirectoryIfMissing True (takeDirectory path)
  value <- BS.readFile source
  exists <- doesFileExist path
  unchanged <- if exists then (== value) <$> BS.readFile path else pure False
  unless unchanged (BS.writeFile path value)
