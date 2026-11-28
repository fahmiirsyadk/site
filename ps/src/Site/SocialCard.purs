module Site.SocialCard
  ( siteName
  , socialCardWidth
  , socialCardHeight
  , hasPlaceholders
  , ditherAlpha
  , wrapTitle
  , cardSvg
  , undrawableProblem
  ) where

import Prelude

import Data.Array as Array
import Data.Array.NonEmpty as NonEmptyArray
import Data.Either (fromRight)
import Data.Enum (fromEnum)
import Data.Foldable (foldl)
import Data.Function.Uncurried (Fn3, Fn5, mkFn3, mkFn5)
import Data.Int (hexadecimal, toNumber, toStringAs)
import Data.Maybe (Maybe(..), fromMaybe)
import Data.Nullable (Nullable, toNullable)
import Data.Number as N
import Data.String (Pattern(..), contains, joinWith, toUpper, trim)
import Data.String.CodePoints as CodePoints
import Data.String.Regex (Regex, match, regex, replace', split)
import Data.String.Regex.Flags (global, noFlags, unicode)
import Data.String.Regex.Unsafe (unsafeRegex)
import Site.Markup (escapeMarkup)

foreign import siteName :: String

foreign import socialCardWidth :: Int

foreign import socialCardHeight :: Int

edgeFadeWidth :: Number
edgeFadeWidth = 0.08

bayerMatrix :: Array (Array Int)
bayerMatrix =
  [ [ 0, 192, 48, 240 ]
  , [ 128, 64, 176, 112 ]
  , [ 32, 224, 16, 208 ]
  , [ 160, 96, 144, 80 ]
  ]

maxLineLength :: Int
maxLineLength = 25

maxLines :: Int
maxLines = 4

maxTruncatedLength :: Int
maxTruncatedLength = 19

lineHeight :: Int
lineHeight = 108

centreBaseline :: Int
centreBaseline = 360

titlePlaceholder :: String
titlePlaceholder = "{{TITLE_LINES}}"

coverPlaceholder :: String
coverPlaceholder = "{{COVER}}"

hasPlaceholders :: String -> Boolean
hasPlaceholders template =
  contains (Pattern titlePlaceholder) template && contains (Pattern coverPlaceholder) template

clamp :: Number -> Number -> Number -> Number
clamp low high value = N.max low (N.min high value)

smoothstep :: Number -> Number -> Number -> Number
smoothstep edge0 edge1 value =
  let
    t = clamp 0.0 1.0 ((value - edge0) / (edge1 - edge0))
  in
    t * t * (3.0 - 2.0 * t)

edgeFade :: Number -> Number
edgeFade position = smoothstep 0.0 edgeFadeWidth position * smoothstep 0.0 edgeFadeWidth (1.0 - position)

thresholdAt :: Int -> Int -> Number
thresholdAt x y =
  let
    cell = fromMaybe 0 (Array.index bayerMatrix (y `mod` 4) >>= \row -> Array.index row (x `mod` 4))
  in
    clamp 0.001 0.999 (toNumber cell / 255.0 - 0.1)

ditherAlpha :: Fn5 Int Int Int Int Int Int
ditherAlpha = mkFn5 \width height x y luminance ->
  let
    edge = edgeFade (toNumber x / toNumber width) * edgeFade (toNumber y / toNumber height)
    value = 1.0 + (toNumber luminance / 255.0 - 1.0) * edge
  in
    if thresholdAt x y <= value then 0 else 255

wrapWords :: Array String -> Array String
wrapWords = foldl step []
  where
  step lines word = case Array.last lines of
    Nothing -> [ word ]
    Just current ->
      let
        candidate = current <> " " <> word
      in
        if maxLineLength < CodePoints.length candidate then Array.snoc lines word
        else Array.snoc (fromMaybe [] (Array.init lines)) candidate

truncateLine :: String -> String
truncateLine line = trim (CodePoints.take maxTruncatedLength line) <> "…"

whitespace :: Regex
whitespace = unsafeRegex "\\s+" noFlags

wrapTitle :: String -> Array String
wrapTitle title =
  let
    words = Array.filter (_ /= "") (split whitespace title)
    lines = wrapWords (if Array.null words then [ siteName ] else words)
  in
    if Array.length lines <= maxLines then lines
    else Array.snoc (Array.take (maxLines - 1) lines) (truncateLine (fromMaybe "" (Array.index lines (maxLines - 1))))

titleMarkup :: String -> String
titleMarkup title =
  let
    lines = wrapTitle title
    firstBaseline = centreBaseline - ((Array.length lines - 1) * lineHeight) / 2
  in
    joinWith "\n "
      ( Array.mapWithIndex
          (\index line -> "<text x=\"600\" y=\"" <> show (firstBaseline + index * lineHeight) <> "\">" <> escapeMarkup line <> "</text>")
          lines
      )

placeholderPattern :: Regex
placeholderPattern = unsafeRegex "\\{\\{(?:TITLE_LINES|COVER)\\}\\}" global

cardSvg :: Fn3 String String String String
cardSvg = mkFn3 \template title cover ->
  replace' placeholderPattern (\placeholder _ -> if placeholder == coverPlaceholder then cover else titleMarkup title) template

invalidInMarkup :: Regex
invalidInMarkup =
  fromRight (unsafeRegex "$^" noFlags)
    (regex "[^\\u0009\\u000A\\u000D\\u0020-\\uD7FF\\uE000-\\uFFFD\\u{10000}-\\u{10FFFF}]" unicode)

padHex :: String -> String
padHex hex = if CodePoints.length hex < 4 then padHex ("0" <> hex) else hex

undrawableProblem :: String -> Nullable String
undrawableProblem title = toNullable do
  found <- match invalidInMarkup title
  character <- NonEmptyArray.head found
  point <- CodePoints.codePointAt 0 character
  pure ("contains U+" <> padHex (toUpper (toStringAs hexadecimal (fromEnum point))) <> ", which a card cannot draw")
