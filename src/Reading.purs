module Site.Reading
  ( HeadingPosition
  , ReadingProgress
  , ProgressCommand
  , clampProgress
  , clampPercent
  , scrollPercentage
  , progressScrollTarget
  , readingProgressOf
  , progressCommandOf
  , emptyReadingProgress
  , readingProgressSchema
  , progressCommandSchema
  ) where

import Prelude

import Data.Function.Uncurried (Fn2, mkFn2)
import Data.Int (floor)
import Data.Maybe (Maybe(..))
import EffectTS.Option (Option, fromMaybe)
import EffectTS.Schema (Schema, array, int, string, struct, taggedUnion)
import EffectTS.TaggedUnion (TaggedUnion, tagged)
import Site.Ffi.ReadingBrowser (Geometry)

type HeadingPosition = { id :: String, level :: Int, progress :: Int }

type ReadingProgress = { percent :: Int, headings :: Array HeadingPosition }

type ProgressCommand = TaggedUnion
  ( "AdjustBy" :: { delta :: Int }
  , "SelectAt" :: { percent :: Int }
  )

headingAnchorRatio :: Number
headingAnchorRatio = 0.35

clampProgress :: Number -> Number
clampProgress value = min 100.0 (max 0.0 value)

clampPercent :: Number -> Int
clampPercent value = floor (clampProgress value + 0.5)

percentOf :: Number -> Number -> Int
percentOf offset range = if range <= 0.0 then 0 else clampPercent ((offset / range) * 100.0)

scrollPercentage :: Fn2 Number Number Int
scrollPercentage = mkFn2 percentOf

progressScrollTarget :: Fn2 Number Number Number
progressScrollTarget = mkFn2 \range percent -> range * (clampProgress percent / 100.0)

readingProgressOf :: Geometry -> ReadingProgress
readingProgressOf geometry =
  { percent: percentOf geometry.scrollTop range
  , headings: geometry.headings <#> \heading ->
      { id: heading.id
      , level: heading.level
      , progress:
          if range == 0.0 then 0
          else clampPercent
            (((geometry.scrollTop + heading.top - geometry.rootTop - markerLine) / range) * 100.0)
      }
  }
  where
  range = max 0.0 (geometry.scrollHeight - geometry.clientHeight)
  markerLine = geometry.clientHeight * headingAnchorRatio

adjustBy :: Int -> ProgressCommand
adjustBy delta = tagged @"AdjustBy" { delta }

selectAt :: Int -> ProgressCommand
selectAt percent = tagged @"SelectAt" { percent }

progressCommandOf :: String -> Option ProgressCommand
progressCommandOf key = fromMaybe case key of
  "ArrowUp" -> Just (adjustBy (-5))
  "ArrowLeft" -> Just (adjustBy (-5))
  "ArrowDown" -> Just (adjustBy 5)
  "ArrowRight" -> Just (adjustBy 5)
  "PageUp" -> Just (adjustBy (-10))
  "PageDown" -> Just (adjustBy 10)
  "Home" -> Just (selectAt 0)
  "End" -> Just (selectAt 100)
  _ -> Nothing

emptyReadingProgress :: ReadingProgress
emptyReadingProgress = { percent: 0, headings: [] }

readingProgressSchema :: Schema ReadingProgress
readingProgressSchema = struct
  { percent: int
  , headings: array (struct { id: string, level: int, progress: int })
  }

progressCommandSchema :: Schema ProgressCommand
progressCommandSchema = taggedUnion
  { "AdjustBy": { delta: int }
  , "SelectAt": { percent: int }
  }
