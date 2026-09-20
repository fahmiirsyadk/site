-----------------------------------------------------------------------------
module AssetVersion
  ( buildVersion
  , versionInputs
  ) where
-----------------------------------------------------------------------------
import           Data.Bits (xor)
import qualified Data.ByteString.Lazy as BL
import qualified Data.ByteString.Lazy.Char8 as BLC
import           Data.List (sort)
import           Data.Word (Word64)
import           Miso.String (MisoString, ms)
import           Numeric (showHex)
import           System.Directory (doesFileExist)
import           System.FilePath ((</>))
-----------------------------------------------------------------------------
-- | The deploy payload that must move as one cache version.  Sorting the names
-- makes the stamp independent of filesystem enumeration order; names are fed
-- into the hash as well as bytes, so two different file sets cannot silently
-- collide through concatenation.
versionedFiles :: [FilePath]
versionedFiles = sort
  [ "app.wasm"
  , "ghc_wasm_jsffi.js"
  , "index.js"
  , "styles.css"
  ]
-----------------------------------------------------------------------------
versionInputs :: FilePath -> IO [(FilePath, BL.ByteString)]
versionInputs target = do
  existing <- filterM (doesFileExist . (target </>)) versionedFiles
  mapM readInput existing
  where
    readInput name = do
      bytes <- BL.readFile (target </> name)
      pure (name, bytes)
    filterM _ [] = pure []
    filterM predicate (value : values) = do
      keep <- predicate value
      rest <- filterM predicate values
      pure (if keep then value : rest else rest)
-----------------------------------------------------------------------------
-- | FNV-1a over sorted names and contents.  A JavaScript build may omit the
-- WASM and post-link glue; its available loader/CSS files still receive a
-- deterministic stamp instead of falling back to an unrelated single file.
buildVersion :: FilePath -> IO MisoString
buildVersion target = do
  inputs <- versionInputs target
  pure $ case inputs of
    [] -> ms ("dev" :: String)
    _  -> ms (showHex (foldl' hashInput offsetBasis inputs) "")
  where
    hashInput hash (name, contents) =
      fnv1a hash (BLC.pack name <> BL.singleton 0 <> contents <> BL.singleton 0)
    offsetBasis :: Word64
    offsetBasis = 0xcbf29ce484222325
    fnv1a :: Word64 -> BL.ByteString -> Word64
    fnv1a = BL.foldl' step
      where
        step hash byte = (xor hash (fromIntegral byte)) * 0x100000001b3
