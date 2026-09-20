{-# LANGUAGE OverloadedStrings #-}

module Site.Content.Compiler.Frontmatter
  ( compilePost
  , validateSlug
  ) where

import Data.Aeson (FromJSON (..), (.:), (.:?), (.!=), withObject)
import qualified Data.Aeson.KeyMap as KeyMap
import qualified Data.Text as T
import qualified Data.Text.Encoding as TE
import Data.Time (ZonedTime, defaultTimeLocale, formatTime, parseTimeM)
import Data.Yaml (decodeEither')
import System.FilePath (dropExtension, takeFileName)
import Site.Content.Compiler.Markdown (ParsedDocument (..), parseMarkdown)
import qualified Site.Content.Compiler.Markdown as Markdown
import Site.Content.Types (Post (..), PublicationStatus (..), TocEntry (..))
import Site.Section (parseSection)

data Frontmatter = Frontmatter
  { frontTitle :: T.Text
  , frontDate :: T.Text
  , frontSlug :: Maybe T.Text
  , frontSection :: T.Text
  , frontStatus :: T.Text
  , frontTags :: [T.Text]
  , frontExcerpt :: T.Text
  , frontBanner :: T.Text
  , frontOgTitle :: T.Text
  , frontOgDescription :: T.Text
  , frontOgImage :: T.Text
  }

instance FromJSON Frontmatter where
  parseJSON = withObject "frontmatter" $ \object -> do
    title <- object .: "title"
    date <- object .:? "date" .!= ""
    slug <- if KeyMap.member "slug" object
      then Just <$> object .: "slug"
      else pure Nothing
    section <- object .:? "section" .!= "thought"
    status <- object .:? "status" .!= "draft"
    tags <- object .:? "tags" .!= []
    excerpt <- object .:? "excerpt" .!= ""
    banner <- object .:? "banner" .!= ""
    ogTitle <- object .:? "ogTitle" .!= ""
    ogDescription <- object .:? "ogDescription" .!= ""
    ogImage <- object .:? "ogImage" .!= ""
    pure Frontmatter
      { frontTitle = title
      , frontDate = date
      , frontSlug = slug
      , frontSection = section
      , frontStatus = status
      , frontTags = tags
      , frontExcerpt = excerpt
      , frontBanner = banner
      , frontOgTitle = ogTitle
      , frontOgDescription = ogDescription
      , frontOgImage = ogImage
      }

compilePost :: FilePath -> T.Text -> Either String Post
compilePost path source = do
  (metadata, body) <- splitFrontmatter path source
  front <- either (Left . show) Right (decodeEither' (TE.encodeUtf8 metadata))
  section <- maybe (Left (path <> ": unknown section " <> T.unpack (frontSection front))) Right
    (parseSection (frontSection front))
  status <- parseStatus path (frontStatus front)
  slug <- validateSlug path (maybe (fallbackSlug path) id (frontSlug front))
  document <- parseMarkdown path body
  dateLabel <- dateLabelFor path (frontDate front)
  pure Post
    { postTitle = frontTitle front
    , postDate = frontDate front
    , postDateLabel = dateLabel
    , postSlug = slug
    , postSection = section
    , postStatus = status
    , postTags = frontTags front
    , postExcerpt = frontExcerpt front
    , postBanner = frontBanner front
    , postOgTitle = frontOgTitle front
    , postOgDescription = frontOgDescription front
    , postOgImage = frontOgImage front
    , postBody = parsedBlocks document
    , postToc = map tocEntry (parsedToc document)
    }
  where
    tocEntry entry = TocEntry
      (Markdown.tocId entry)
      (Markdown.tocLabel entry)
      (Markdown.tocLevel entry)

splitFrontmatter :: FilePath -> T.Text -> Either String (T.Text, T.Text)
splitFrontmatter path source = case T.lines source of
  (first : rest) | first == "---" ->
    case break (== "---") rest of
      (header, _ : body) -> Right (T.unlines header, T.unlines body)
      _ -> Left (path <> ": unterminated frontmatter")
  _ -> Left (path <> ": frontmatter must start with ---")

parseStatus :: FilePath -> T.Text -> Either String PublicationStatus
parseStatus _ "published" = Right Published
parseStatus _ "draft" = Right Draft
parseStatus path value = Left (path <> ": unknown status " <> T.unpack value)

dateLabelFor :: FilePath -> T.Text -> Either String T.Text
dateLabelFor _ "" = Right ""
dateLabelFor path value = case (parseTimeM True defaultTimeLocale "%Y-%m-%dT%H:%M:%S%z" (T.unpack value) :: Maybe ZonedTime) of
  Nothing -> Left (path <> ": invalid date " <> T.unpack value)
  Just date -> Right (T.pack (formatTime defaultTimeLocale "%b %-d, %Y" date))

fallbackSlug :: FilePath -> T.Text
fallbackSlug = T.pack . dropExtension . takeFileName

-- | Validate the single URL segment used below a section route.
--
-- Slugs intentionally use a small ASCII grammar rather than URL escaping:
-- one or more lowercase ASCII letters/digits separated by single hyphens.
-- This rejects empty values, traversal segments, path separators, query/hash
-- delimiters, percent-encoded separators, and Unicode confusables before a
-- slug can reach route generation or a filesystem path. Route names such as
-- @index@ remain valid because they are still beneath their section path.
validateSlug :: FilePath -> T.Text -> Either String T.Text
validateSlug path slug
  | T.null slug = invalid "must not be empty"
  | not (validSegment slug) = invalid "must match [a-z0-9]+(?:-[a-z0-9]+)*"
  | otherwise = Right slug
  where
    invalid reason = Left (path <> ": invalid slug " <> showText slug <> "; " <> reason)
    showText value = "\"" <> T.unpack value <> "\""

    validSegment value =
      not (T.null value)
        && T.all validCharacter value
        && all (not . T.null) (T.splitOn "-" value)

    validCharacter character =
      (character >= 'a' && character <= 'z')
        || (character >= '0' && character <= '9')
        || character == '-'
