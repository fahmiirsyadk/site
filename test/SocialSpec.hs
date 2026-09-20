-----------------------------------------------------------------------------
{-# LANGUAGE OverloadedStrings #-}
{-# LANGUAGE ScopedTypeVariables #-}
-----------------------------------------------------------------------------
-- | Social asset safety regressions, rendered with the local ImageMagick.
--
-- The fixtures live under the real static root so the symlink-containment
-- check exercises the same code path production uses.
module Main (main) where
-----------------------------------------------------------------------------
import           Control.Exception (finally, try)
import           Control.Monad (unless)
import qualified Data.ByteString as BS
import           Data.List (isInfixOf)
import           Data.Text (Text)
import qualified Data.Text as T
import           System.Directory
                 ( createDirectory
                 , createFileLink
                 , getTemporaryDirectory
                 , removeFile
                 , removePathForcibly
                 )
import           System.FilePath (takeDirectory, takeFileName, (</>))
import           System.IO (hClose, openTempFile)
import           System.Process (callProcess)
-----------------------------------------------------------------------------
import           Site.Social.Cards
                 ( Field (..)
                 , Resolved (..)
                 , SocialError (..)
                 , defaultPaths
                 , Paths (..)
                 , coverMarkup
                 , ditherRgba
                 , resolveLocalAsset
                 )
-----------------------------------------------------------------------------
main :: IO ()
main = do
  ditherSpec
  fixtures <- createTempDirectory (socialDirectory defaultPaths </> ".fixtures-")
  temporaryRoot <- getTemporaryDirectory
  outside <- createTempDirectory (temporaryRoot </> "faah-social-outside-")
  (runFixtures fixtures outside) `finally` do
    removePathForcibly fixtures
    removePathForcibly outside
-----------------------------------------------------------------------------
ditherSpec :: IO ()
ditherSpec = do
  let dark = ditherRgba 8 8 (BS.replicate 64 0)
      light = ditherRgba 8 8 (BS.replicate 64 255)
  check "dithered cover is RGBA" (BS.length dark == 8 * 8 * 4)
  check "dither paints dark pixels with ink" (any (== 255) (alphas dark))
  check "dither leaves a light field clear" (all (== 0) (alphas light))
  where
    alphas bytes = [BS.index bytes (index * 4 + 3) | index <- [0 .. 63]]
-----------------------------------------------------------------------------
runFixtures :: FilePath -> FilePath -> IO ()
runFixtures fixtures outside = do
  let red = fixtures </> "red.png"
      blue = fixtures </> "blue.png"
      animated = fixtures </> "animated.gif"
      still = fixtures </> "still.gif"
      outsideFile = outside </> "outside.png"
      symlink = fixtures </> "outside.png"
  callProcess "convert" ["-size", "2x2", "xc:red", red]
  callProcess "convert" ["-size", "2x2", "xc:blue", blue]
  callProcess "convert" ["-delay", "10", "-loop", "0", red, blue, animated]
  callProcess "convert" [red, still]
  callProcess "convert" [red, outsideFile]
  createFileLink outsideFile symlink

  banner <- resolveLocalAsset "social-fixture.md" Banner (fixturePath fixtures "animated.gif")
  case banner of
    Just image@(LocalImage {}) | resolvedAnimated image -> pure ()
    _ -> fail "animated banner was not identified as animated"
  cover <- coverMarkup (takeDirectory fixtures) banner
  check "animated banner falls back to the default dithered cover"
    (not (T.null cover) && "data:image/png;base64," `T.isInfixOf` cover)

  stillAsset <- resolveLocalAsset "social-fixture.md" OgImage (fixturePath fixtures "still.gif")
  case stillAsset of
    Just image@(LocalImage {}) | not (resolvedAnimated image) -> pure ()
    _ -> fail "still GIF was not accepted as a still image"

  expectFailure "animated ogImage"
    (resolveLocalAsset "social-fixture.md" OgImage (fixturePath fixtures "animated.gif"))
    "must be a still image"
  expectFailure "symlink containment"
    (resolveLocalAsset "social-fixture.md" Banner (fixturePath fixtures "outside.png"))
    "through a symlink"
-----------------------------------------------------------------------------
fixturePath :: FilePath -> FilePath -> Text
fixturePath fixtures name =
  T.pack ("/assets/social/" <> takeFileName fixtures <> "/" <> name)
-----------------------------------------------------------------------------
expectFailure :: String -> IO (Maybe Resolved) -> String -> IO ()
expectFailure label action needle = do
  result <- try action :: IO (Either SocialError (Maybe Resolved))
  case result of
    Right _ -> fail (label <> ": expected failure")
    Left (SocialError message) ->
      unless (needle `isInfixOf` message) $
        fail (label <> ": unexpected error: " <> message)
-----------------------------------------------------------------------------
createTempDirectory :: FilePath -> IO FilePath
createTempDirectory template = do
  (path, handle) <- openTempFile (takeDirectory template) (takeFileName template)
  hClose handle
  removeFile path
  createDirectory path
  pure path
-----------------------------------------------------------------------------
check :: String -> Bool -> IO ()
check label condition = unless condition (fail (label <> " failed"))
