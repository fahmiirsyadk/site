-----------------------------------------------------------------------------
{-# LANGUAGE OverloadedStrings #-}
-----------------------------------------------------------------------------
module Main (main) where
-----------------------------------------------------------------------------
import           Control.Exception (finally)
import           Control.Monad (unless)
import qualified Data.ByteString.Lazy.Char8 as BL8
import           Data.List (isInfixOf)
import           System.Directory
                 ( createDirectory
                 , getTemporaryDirectory
                 , removeFile
                 , removePathForcibly
                 )
import           System.Exit (ExitCode (..), exitFailure, exitSuccess)
import           System.FilePath ((</>))
import           System.IO (hClose, openTempFile)
import           System.Process (readProcessWithExitCode)
-----------------------------------------------------------------------------
import           AssetVersion (buildVersion)
import           Feed (feedXml, feedXmlFor, sitemapXml)
import           Miso (View)
import           Miso.Html.Render (toHtml)
import qualified Miso.String as MS
import           Site.Action (Action)
import qualified Site.Config as Config
import qualified Site.Content as Content
import           Site.Document (documentView)
import qualified Site.Meta as Meta
import           Site.Model (Model)
import           Site.Route (Route (..))
-----------------------------------------------------------------------------
main :: IO ()
main = do
  check "published-only feed excludes draft content"
    (not (isInfixOf "everyone-is-narcissistic-today" feedXml))
  check "feed has one item per published post" =<< parsesFeed feedXml
  check "sitemap is XML" =<< parsesSitemap sitemapXml
  jsonSpec
  documentSpec
  hostileFeedSpec
  versionSpec
  exitSuccess
  where
    check label ok = unless ok (putStrLn ("FAIL: " <> label) >> exitFailure)
-----------------------------------------------------------------------------
jsonSpec :: IO ()
jsonSpec = do
  let route = Post Config.thoughtSection "chaotic-pendulum"
      meta = Meta.metaForRoute route
      encoded = MS.unpack (Meta.jsonLdScript route meta)
  runPython "json" [] jsonParser encoded
  check "article JSON-LD uses BlogPosting"
    (isInfixOf "BlogPosting" encoded)
  check "JSON-LD has a publication date"
    (isInfixOf "datePublished" encoded)
  let hostile = meta
        { Meta.metaTitle = "</script><script>alert(1)</script>&"
        , Meta.metaDescription = "<hostile>&"
        }
      hostileEncoded = MS.unpack (Meta.jsonLdScript route hostile)
  check "JSON-LD cannot close its script element"
    (not (isInfixOf "</script>" hostileEncoded))
  runPython "hostile JSON" [] jsonParser hostileEncoded
  where
    check label ok = unless ok (putStrLn ("FAIL: " <> label) >> exitFailure)
-----------------------------------------------------------------------------
documentSpec :: IO ()
documentSpec = do
  let route = Post Config.thoughtSection "chaotic-pendulum"
      meta = Meta.metaForRoute route
      html = BL8.unpack (toHtml (documentView "test" route meta :: [View () Model Action]))
  check "document advertises RSS discovery" (isInfixOf "application/rss+xml" html)
  check "document embeds JSON-LD" (isInfixOf "application/ld+json" html)
  check "document keeps the article title distinct from social title"
    (isInfixOf "<title>Chaotic pendulum</title>" html
      && isInfixOf "Chaotic Pendulum: Compassion, Judgment, and the Room That Won't Sit Still" html)
  check "document uses actual image dimensions"
    (isInfixOf "content=\"1672\"" html && isInfixOf "content=\"941\"" html)
  where
    check label ok = unless ok (putStrLn ("FAIL: " <> label) >> exitFailure)
-----------------------------------------------------------------------------
hostileFeedSpec :: IO ()
hostileFeedSpec = do
  case Content.publishedPosts of
    [] -> putStrLn "FAIL: no published post fixture" >> exitFailure
    post : _ -> do
      let hostile = post
            { Content.postTitle = "<hostile>&"
            , Content.postExcerpt = "description < &"
            , Content.postOgDescription = ""
            }
      runPython "hostile RSS" [] hostileXmlParser (feedXmlFor [hostile])
-----------------------------------------------------------------------------
versionSpec :: IO ()
versionSpec = withTempDirectory $ \target -> do
  writeFiles target
  first <- version target
  second <- version target
  check "asset hash is deterministic" (first == second)
  writeFile (target </> "styles.css") "changed CSS"
  third <- version target
  check "CSS changes the shared asset hash" (first /= third)
  createDirectory (target </> "js")
  writeFile (target </> "js" </> "index.js") "js loader"
  writeFile (target </> "js" </> "styles.css") "js CSS"
  jsVersion <- version (target </> "js")
  check "JS-only output receives a version" (jsVersion /= "dev")
  where
    version target = MS.unpack <$> buildVersion target
    check label ok = unless ok (putStrLn ("FAIL: " <> label) >> exitFailure)
-----------------------------------------------------------------------------
writeFiles :: FilePath -> IO ()
writeFiles target = do
  writeFile (target </> "styles.css") "CSS"
  writeFile (target </> "index.js") "loader"
  writeFile (target </> "ghc_wasm_jsffi.js") "glue"
  writeFile (target </> "app.wasm") "wasm"
-----------------------------------------------------------------------------
parsesFeed :: String -> IO Bool
parsesFeed value = do
  result <- runPythonResult "feed" [show (length Content.publishedPosts)] feedParser value
  pure (result == ExitSuccess)
-----------------------------------------------------------------------------
parsesSitemap :: String -> IO Bool
parsesSitemap value = do
  result <- runPythonResult "sitemap" [] sitemapParser value
  pure (result == ExitSuccess)
-----------------------------------------------------------------------------
runPython :: String -> [String] -> String -> String -> IO ()
runPython label args script input = do
  result <- runPythonResult label args script input
  unless (result == ExitSuccess) exitFailure
-----------------------------------------------------------------------------
runPythonResult :: String -> [String] -> String -> String -> IO ExitCode
runPythonResult label args script input = do
  (code, stdout, stderr) <- readProcessWithExitCode "python3" ("-c" : script : args) input
  case code of
    ExitSuccess -> pure code
    ExitFailure _ -> do
      putStrLn ("FAIL: " <> label <> " parser: " <> stdout <> stderr)
      pure code
-----------------------------------------------------------------------------
feedParser :: String
feedParser = unlines
  [ "import re, sys, xml.etree.ElementTree as ET"
  , "root = ET.fromstring(sys.stdin.read())"
  , "assert root.tag == 'rss' and root.attrib['version'] == '2.0'"
  , "channel = root.find('channel')"
  , "assert channel is not None"
  , "assert channel.find('{http://www.w3.org/2005/Atom}link').attrib['rel'] == 'self'"
  , "items = channel.findall('item')"
  , "assert len(items) == int(sys.argv[1])"
  , "for item in items:"
  , "  assert item.findtext('link') == item.findtext('guid')"
  , "  assert item.find('guid').attrib['isPermaLink'] == 'true'"
  , "  assert re.fullmatch(r'[A-Z][a-z]{2}, [0-9]{1,2} [A-Z][a-z]{2} [0-9]{4} [0-9]{2}:[0-9]{2}:[0-9]{2} [+-][0-9]{4}', item.findtext('pubDate'))"
  , "  assert item.findtext('description')"
  ]
-----------------------------------------------------------------------------
hostileXmlParser :: String
hostileXmlParser = unlines
  [ "import sys, xml.etree.ElementTree as ET"
  , "root = ET.fromstring(sys.stdin.read())"
  , "item = root.find('./channel/item')"
  , "assert item.findtext('title') == '<hostile>&'"
  , "assert item.findtext('description') == 'description < &'"
  ]
-----------------------------------------------------------------------------
jsonParser :: String
jsonParser = unlines
  [ "import json, sys"
  , "value = json.loads(sys.stdin.read())"
  , "assert value['@context'] == 'https://schema.org'"
  , "assert value['@type'] == 'BlogPosting'"
  , "assert value['author']['name']"
  , "assert value['image']['width'] == 1672 and value['image']['height'] == 941"
  , "assert value['image']['encodingFormat'] == 'image/png'"
  , "assert value['image']['caption'] == 'Chaotic pendulum — Faah'"
  , "assert value['datePublished'].endswith('+07:00')"
  ]
-----------------------------------------------------------------------------
sitemapParser :: String
sitemapParser = unlines
  [ "import sys, xml.etree.ElementTree as ET"
  , "root = ET.fromstring(sys.stdin.read())"
  , "assert root.tag.endswith('urlset')"
  , "assert all(node.find('{http://www.sitemaps.org/schemas/sitemap/0.9}loc') is not None for node in root)"
  ]
-----------------------------------------------------------------------------
withTempDirectory :: (FilePath -> IO ()) -> IO ()
withTempDirectory action = do
  root <- getTemporaryDirectory
  (path, handle) <- openTempFile root "site-miso-seo-spec"
  hClose handle
  removeFile path
  createDirectory path
  action path `finally` removePathForcibly path
