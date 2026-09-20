{-# LANGUAGE LambdaCase #-}
{-# LANGUAGE OverloadedStrings #-}

module Main (main) where

import Control.Monad (unless)
import Data.List (nub)
import qualified Data.Text as T
import Site.Content.Compiler.Frontmatter (compilePost)
import Site.Content.Compiler.Highlight (highlightPosts)
import Site.Content.Types (Post (..), TocEntry (..))
import Site.Prose.Types (Block (..), ColumnAlignment (..), Footnote (..), Inline (..))

main :: IO ()
main = do
  post <- case compilePost "fixture.md" fixture of
    Left errorMessage -> fail errorMessage
    Right value -> pure value
  check "titled link, image, and video" (hasTitledMedia (postBody post))
  check "ordered-list start" (hasBlock matchesOrdered (postBody post))
  check "table alignment" (hasBlock matchesTable (postBody post))
  check "heading collision" (map tocId (postToc post) == ["same", "same-2", "same-2-2", "heading", "heading-2"])
  check "heading ids are nonempty and globally unique"
    (let ids = map tocId (postToc post) in all (not . T.null) ids && length ids == length (nub ids))
  check "safe slug grammar" (case compilePost "slug.md" (replaceSlug fixture "a-safe-slug") of
    Right value -> postSlug value == "a-safe-slug"
    Left _ -> False)
  check "unsafe slug rejection" (all rejects ["", ".", "..", "../escape", "foo/bar", "foo?bar", "foo#bar", "foo\\bar", "%2f", "Foo", "你好"])
  check "unsafe fallback slug rejection" (case compilePost "unsafe name.md" (T.replace "slug: fixture\n" "" fixture) of
    Left _ -> True
    Right _ -> False)
  yamlPost <- case compilePost "yaml.md" yamlFixture of
    Left errorMessage -> fail errorMessage
    Right value -> pure value
  check "quoted hash survives native YAML" (postTitle yamlPost == "Quoted # title")
  check "multiline YAML survives native YAML"
    (postOgDescription yamlPost == "first line\nsecond line\n")
  check "raw HTML rejection" (case compilePost "raw.md" (frontmatter <> "<span>raw</span>") of
    Left _ -> True
    Right _ -> False)
  check "invalid date rejection" (case compilePost "date.md" (replaceDate fixture) of
    Left _ -> True
    Right _ -> False)
  highlighted <- highlightPosts (postBody post)
  case highlighted of
    Left errorMessage -> fail errorMessage
    Right body -> check "highlighted spans" (hasSpan body)
  putStrLn "compiler checks passed"
  where
    matchesOrdered (OrderedList 3 _) = True
    matchesOrdered _ = False
    matchesTable (Table [AlignLeft, AlignCenter, AlignRight] _ _) = True
    matchesTable _ = False
    rejects slug = case compilePost "slug.md" (replaceSlug fixture slug) of
      Left _ -> True
      Right _ -> False

check :: String -> Bool -> IO ()
check label condition = unless condition (fail (label <> " failed"))

hasBlock :: (Block -> Bool) -> [Block] -> Bool
hasBlock predicate = any (\block -> predicate block || nested block)
  where
    nested (BulletList items) = any (hasBlock predicate) items
    nested (OrderedList _ items) = any (hasBlock predicate) items
    nested (BlockQuote blocks) = hasBlock predicate blocks
    nested (Footnotes notes) = any (hasBlock predicate . footnoteBlocks) notes
    nested _ = False

hasTitledMedia :: [Block] -> Bool
hasTitledMedia = any (hasInline . blockInlines)
  where
    hasInline = any $ \case
      Link _ (Just "link title") _ -> True
      Image _ _ (Just "image title") -> True
      PlainImage _ _ (Just "gif title") -> True
      Video _ _ (Just "video title") -> True
      _ -> False
    blockInlines (Paragraph inlines) = inlines
    blockInlines (Plain inlines) = inlines
    blockInlines (Heading _ _ inlines) = inlines
    blockInlines _ = []

hasSpan :: [Block] -> Bool
hasSpan = any (anyInline . blockInlines)
  where
    anyInline = any $ \case
      Span _ _ -> True
      Emphasis values -> anyInline values
      Strong values -> anyInline values
      Link _ _ values -> anyInline values
      _ -> False
    blockInlines (Paragraph inlines) = inlines
    blockInlines (Plain inlines) = inlines
    blockInlines (Heading _ _ inlines) = inlines
    blockInlines (CodeBlock _ inlines) = inlines
    blockInlines _ = []

frontmatter :: T.Text
frontmatter = "---\n"
  <> "title: Fixture\n"
  <> "date: \"2026-09-14T12:00:00+00:00\"\n"
  <> "slug: fixture\n"
  <> "section: lab\n"
  <> "status: published\n"
  <> "tags: [fixture]\n"
  <> "---\n"

fixture :: T.Text
fixture = frontmatter
  <> "## Same\n\n"
  <> "## Same\n\n"
  <> "## Same-2\n\n"
  <> "## 你好\n\n"
  <> "## !!!\n\n"
  <> "[link](https://example.com \"link title\") ![image](/image.png \"image title\") ![gif](/image.gif \"gif title\") ![video](/animation.mp4 \"video title\")\n\n"
  <> "3. starts later\n\n"
  <> "| Left | Center | Right |\n| :--- | :---: | ---: |\n| one | two | three |\n\n"
  <> "```javascript\nconst answer = 42\n```\n"

replaceDate :: T.Text -> T.Text
replaceDate = T.replace "2026-09-14" "not-a-date"

yamlFixture :: T.Text
yamlFixture = "---\n"
  <> "title: \"Quoted # title\"\n"
  <> "slug: yaml-fixture\n"
  <> "section: thought\n"
  <> "status: draft\n"
  <> "ogDescription: |\n"
  <> "  first line\n"
  <> "  second line\n"
  <> "---\n"
  <> "Body\n"

replaceSlug :: T.Text -> T.Text -> T.Text
replaceSlug source value = T.replace "slug: fixture" ("slug: \"" <> escape value <> "\"") source
  where
    escape = T.replace "\\" "\\\\" . T.replace "\"" "\\\""
