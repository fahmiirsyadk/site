module Site.Post
  ( PostReveal
  , CopyStatus
  , CopyState
  , sectionSchema
  , allSections
  , tocEntrySchema
  , summarySchema
  , postSchema
  , bodyTagSchema
  , bodyNodeSchema
  , postRevealSchema
  , copyStateSchema
  , socialCardPath
  , socialCardAlt
  , oldestFirst
  , newestFirst
  , oldestSorted
  , newestSorted
  , firstPresent
  , visibleSlices
  , isRevealPending
  , revealNextSlice
  ) where

import Prelude

import Data.Array as Array
import Data.Function.Uncurried (Fn2, mkFn2, runFn2)
import Data.Maybe (Maybe(..), fromMaybe)
import EffectTS.Option (Option, toMaybe)
import EffectTS.Literal (literal)
import EffectTS.Schema (Schema, array, int, literals, optionFromNullOr, string, struct, suspend, taggedUnion)
import EffectTS.TaggedUnion (TaggedUnion, case_, on, tagged)
import Site.Config (siteName, socialDirectory)
import Safe.Coerce (coerce)
import Site.Ffi.BodyNode (BodyNode(..), BodyTag, BodyTags)
import Site.Ffi.Post (Post, Section, Summary, TocEntry, parseDate, sortedCopy)

sectionSchema :: Schema Section
sectionSchema = literals @( thought :: Unit, lab :: Unit )

allSections :: Array Section
allSections = [ literal @"thought", literal @"lab" ]

tocEntrySchema :: Schema TocEntry
tocEntrySchema = struct { id: string, label: string, level: int }

summarySchema :: Schema Summary
summarySchema = struct
  { slug: string
  , title: string
  , section: sectionSchema
  , date: string
  , dateLabel: string
  , tags: array string
  , excerpt: optionFromNullOr string
  , banner: optionFromNullOr string
  , ogTitle: optionFromNullOr string
  , ogDescription: optionFromNullOr string
  , ogImage: optionFromNullOr string
  , toc: array tocEntrySchema
  }

postSchema :: Schema Post
postSchema = struct
  { slug: string
  , title: string
  , section: sectionSchema
  , date: string
  , dateLabel: string
  , tags: array string
  , excerpt: optionFromNullOr string
  , banner: optionFromNullOr string
  , ogTitle: optionFromNullOr string
  , ogDescription: optionFromNullOr string
  , ogImage: optionFromNullOr string
  , toc: array tocEntrySchema
  , slices: array (array bodyNodeSchema)
  }

bodyTagSchema :: Schema BodyTag
bodyTagSchema = literals @BodyTags

bodyNodeSchema :: Schema BodyNode
bodyNodeSchema = coerce
  ( taggedUnion
      { "Text": { text: string }
      , "Element":
          { tag: bodyTagSchema
          , attrs: array (struct { name: string, value: string })
          , children: array (suspend \_ -> bodyNodeSchema)
          }
      }
  )

type PostReveal = TaggedUnion
  ( "Complete" :: {}
  , "Revealing" :: { shown :: Int }
  )

type CopyStatus = TaggedUnion ( "NotCopied" :: {}, "Copied" :: {} )

type CopyState = { status :: CopyStatus, revision :: Int }

postRevealSchema :: Schema PostReveal
postRevealSchema = taggedUnion { "Complete": {}, "Revealing": { shown: int } }

copyStateSchema :: Schema CopyState
copyStateSchema = struct
  { status: taggedUnion { "NotCopied": {}, "Copied": {} }
  , revision: int
  }

socialCardPath :: { section :: String, slug :: String } -> String
socialCardPath post = socialDirectory <> "/" <> post.section <> "/" <> post.slug <> ".png"

socialCardAlt :: { title :: String } -> String
socialCardAlt post = post.title <> " — " <> siteName

publishedAt :: { date :: String } -> Number
publishedAt post = parseDate post.date

oldestFirst :: Fn2 { date :: String } { date :: String } Number
oldestFirst = mkFn2 \left right -> publishedAt left - publishedAt right

newestFirst :: Fn2 { date :: String } { date :: String } Number
newestFirst = mkFn2 \left right -> publishedAt right - publishedAt left

oldestSorted :: Array Summary -> Array Summary
oldestSorted =
  runFn2 sortedCopy (mkFn2 \left right -> runFn2 oldestFirst { date: left.date } { date: right.date })

newestSorted :: Array Summary -> Array Summary
newestSorted =
  runFn2 sortedCopy (mkFn2 \left right -> runFn2 newestFirst { date: left.date } { date: right.date })

firstPresent :: Fn2 (Array (Option String)) String String
firstPresent = mkFn2 \candidates fallback ->
  fromMaybe fallback (Array.findMap presentValue candidates)
  where
  presentValue candidate = case toMaybe candidate of
    Just value | value /= "" -> Just value
    _ -> Nothing

complete :: PostReveal
complete = tagged @"Complete" {}

revealing :: Int -> PostReveal
revealing shown = tagged @"Revealing" { shown }

sliceHead :: forall a. Int -> Array a -> Array a
sliceHead shown slices =
  Array.take (if shown < 0 then max 0 (Array.length slices + shown) else shown) slices

visibleSlices :: forall a. Fn2 PostReveal (Array a) (Array a)
visibleSlices = mkFn2 \reveal slices ->
  ( case_
      # on @"Complete" (\_ -> slices)
      # on @"Revealing" (\{ shown } -> sliceHead shown slices)
  ) reveal

isRevealPending :: forall a. Fn2 PostReveal (Array a) Boolean
isRevealPending = mkFn2 \reveal slices ->
  ( case_
      # on @"Complete" (\_ -> false)
      # on @"Revealing" (\{ shown } -> shown < Array.length slices)
  ) reveal

revealNextSlice :: forall a. Fn2 PostReveal (Array a) PostReveal
revealNextSlice = mkFn2 \reveal slices ->
  ( case_
      # on @"Complete" (\_ -> complete)
      # on @"Revealing" \{ shown } ->
          if shown + 1 < Array.length slices then revealing (shown + 1) else complete
  ) reveal
