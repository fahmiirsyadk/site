module Site.PostSource
  ( dateLabel
  , slugFromPath
  , splitSource
  ) where

import Prelude

import Data.Array as Array
import Data.Array.NonEmpty as NonEmptyArray
import Data.Int as Int
import Data.Maybe (Maybe, fromMaybe)
import Data.Nullable (Nullable, toNullable)
import Data.String (Pattern(..), split)
import Data.String.CodeUnits as CodeUnits
import Data.String.Regex (Regex, match, replace)
import Data.String.Regex as Regex
import Data.String.Regex.Flags (noFlags)
import Data.String.Regex.Unsafe (unsafeRegex)

monthNames :: Array String
monthNames = [ "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" ]

dateLabel :: String -> String
dateLabel date =
  let
    parts = split (Pattern "-") (CodeUnits.take 10 date)
    part index = fromMaybe "" (Array.index parts index)
    number index = fromMaybe 0 (Int.fromString (part index))
  in
    fromMaybe "" (Array.index monthNames (number 1 - 1)) <> " " <> show (number 2) <> ", " <> part 0

pathSeparator :: Regex
pathSeparator = unsafeRegex "[\\\\/]" noFlags

markdownExtension :: Regex
markdownExtension = unsafeRegex "\\.md$" noFlags

slugFromPath :: String -> String
slugFromPath path = replace markdownExtension "" (fromMaybe "" (Array.last (Regex.split pathSeparator path)))

frontmatterPattern :: Regex
frontmatterPattern = unsafeRegex "^---\\r?\\n([\\s\\S]*?)\\r?\\n---[ \\t]*(?:\\r?\\n|$)([\\s\\S]*)$" noFlags

splitSource :: String -> Nullable { yaml :: String, body :: String }
splitSource source = toNullable do
  groups <- match frontmatterPattern source
  let group index = fromMaybe "" (join (NonEmptyArray.index groups index) :: Maybe String)
  pure { yaml: group 1, body: group 2 }
