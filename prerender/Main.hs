-----------------------------------------------------------------------------
{-# LANGUAGE OverloadedStrings #-}
-----------------------------------------------------------------------------
-- | Static site generator.
--
-- Renders every route in 'Site.Meta.prerenderRoutes' to
-- @OUTPUT_DIRECTORY/<path>/index.html@ with 'Miso.Html.Render.toHtml', using
-- the shared application views, and writes the feed, sitemap, robots file,
-- and 404 page beside them.
--
-- Built with vanilla GHC and miso's @ssr@ flag (see @cabal.project@); the
-- WASM build never compiles this executable.  Run it *after* @make build@,
-- which replaces the default @public/@ directory.
module Main (main) where
-----------------------------------------------------------------------------
import           Control.Monad (forM_)
import qualified Data.ByteString.Lazy as BL
import           System.Directory (createDirectoryIfMissing)
import           System.Environment (getArgs)
import           System.Exit (die)
import           System.FilePath ((</>), takeDirectory)
-----------------------------------------------------------------------------
import           Miso.Html.Render (toHtml)
import qualified Miso.String as MS
-----------------------------------------------------------------------------
import           AssetVersion (buildVersion)
import           Feed (feedXml, robotsTxt, sitemapXml)
import           Site.Document (documentView)
import qualified Site.Meta as Meta
import           Site.Route (Route (..))
import qualified Site.Route as Route
-----------------------------------------------------------------------------
main :: IO ()
main = do
  outputDir <- outputDirectory
  version <- buildVersion outputDir
  putStrLn ("Asset version: " <> MS.unpack version)
  forM_ pages $ \(route, meta) -> do
    let path = outputPath outputDir route
    writeUtf8 path (toHtml (documentView version route meta))
    putStrLn ("  " <> path)
  let missing = NotFound "/404"
  writeUtf8 (outputDir </> "404.html")
    (toHtml (documentView version missing (Meta.metaForRoute missing)))
  writeText (outputDir </> "feed.xml") feedXml
  writeText (outputDir </> "sitemap.xml") sitemapXml
  writeText (outputDir </> "robots.txt") robotsTxt
  putStrLn
    ( "Prerendered "
    <> show (length pages + 1)
    <> " page(s), plus feed.xml, sitemap.xml and robots.txt in "
    <> outputDir
    <> "."
    )
  where
    pages =
      [ (route, Meta.metaForRoute route) | route <- Meta.prerenderRoutes ]
-----------------------------------------------------------------------------
outputDirectory :: IO FilePath
outputDirectory = do
  args <- getArgs
  case args of
    []     -> pure "public"
    [path] -> pure path
    _      -> die "usage: prerender [OUTPUT_DIRECTORY]"
-----------------------------------------------------------------------------
-- | @/thought/@ becomes @OUTPUT_DIRECTORY/thought/index.html@; the root
-- becomes @OUTPUT_DIRECTORY/index.html@.
outputPath :: FilePath -> Route -> FilePath
outputPath outputDir route =
  case dropWhile (== '/') (MS.unpack (Route.routePath route)) of
    ""   -> outputDir </> "index.html"
    rest -> outputDir </> (rest <> "index.html")
-----------------------------------------------------------------------------
writeUtf8 :: FilePath -> BL.ByteString -> IO ()
writeUtf8 path bytes = do
  createDirectoryIfMissing True (takeDirectory path)
  BL.writeFile path bytes
-----------------------------------------------------------------------------
writeText :: FilePath -> String -> IO ()
writeText path contents = do
  createDirectoryIfMissing True (takeDirectory path)
  writeFile path contents
