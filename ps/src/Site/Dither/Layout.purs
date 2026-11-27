-- | Ukuran grid dither untuk sebuah kotak, warna tinta dari CSS, crop "cover" untuk
-- | gambar sumber, dan waktu animasi reveal.
-- |
-- | Dipakai dari TypeScript lewat `src/dither/layout.ts`.
module Site.Dither.Layout
  ( Ink
  , DitherBox
  , DitherGrid
  , SourceSize
  , Crop
  , fallbackInk
  , parseInk
  , inkFromProperty
  , ditherGrid
  , isSameGrid
  , coverCrop
  , revealProgress
  , shouldDrawFrame
  ) where

import Prelude

import Data.Function.Uncurried (Fn2, Fn3, mkFn2, mkFn3)
import Data.Int (hexadecimal, fromStringAs, round, toNumber)
import Data.Maybe (Maybe(..), fromMaybe, maybe)
import Data.String (Pattern(..), stripPrefix, trim)
import Data.String as String
import Data.String.CodeUnits (singleton, toCharArray)
import Data.String.Regex (test)
import Data.String.Regex.Flags (ignoreCase)
import Data.String.Regex.Unsafe (unsafeRegex)
import EffectTS.Option (Option, toMaybe)
import EffectTS.Option as Option

type Ink = { red :: Number, green :: Number, blue :: Number }

type DitherBox = { width :: Number, height :: Number, devicePixelRatio :: Number }

type DitherGrid = { columns :: Int, rows :: Int, cssWidth :: Int, cssHeight :: Int }

type SourceSize = { width :: Number, height :: Number }

type Crop = { x :: Number, y :: Number, width :: Number, height :: Number }

fallbackInk :: Ink
fallbackInk = { red: 1.0, green: 75.0 / 255.0, blue: 38.0 / 255.0 }

revealDurationMilliseconds :: Number
revealDurationMilliseconds = 900.0

frameIntervalMilliseconds :: Number
frameIntervalMilliseconds = 50.0

minimumPixelRatio :: Number
minimumPixelRatio = 1.0

maximumPixelRatio :: Number
maximumPixelRatio = 2.0

-- | Satu kanal warna dari dua digit hex, dalam rentang 0..1.
channelAt :: String -> Int -> Maybe Number
channelAt hex start =
  fromStringAs hexadecimal (String.take 2 (String.drop start hex))
    <#> \value -> toNumber value / 255.0

-- | `#rrggbb`, `rrggbb`, `#rgb` atau `rgb`; selain itu `None`.
parseInk :: String -> Option Ink
parseInk value = Option.fromMaybe do
  let
    trimmed = trim value
    digits = fromMaybe trimmed (stripPrefix (Pattern "#") trimmed)
    expanded =
      if String.length digits == 3 then String.joinWith "" (toCharArray digits <#> \d -> singleton d <> singleton d)
      else digits
  if test sixHexDigits expanded then do
    red <- channelAt expanded 0
    green <- channelAt expanded 2
    blue <- channelAt expanded 4
    pure { red, green, blue }
  else Nothing
  where
  sixHexDigits = unsafeRegex "^[0-9a-f]{6}$" ignoreCase

inkFromProperty :: String -> Ink
inkFromProperty value = maybe fallbackInk identity (toMaybe (parseInk value))

ditherGrid :: DitherBox -> DitherGrid
ditherGrid box =
  { columns: max 1 (round (box.width * ratio))
  , rows: max 1 (round (box.height * ratio))
  , cssWidth: round box.width
  , cssHeight: round box.height
  }
  where
  ratio = min maximumPixelRatio (max minimumPixelRatio box.devicePixelRatio)

isSameGrid :: Fn2 DitherGrid DitherGrid Boolean
isSameGrid = mkFn2 \left right ->
  left.columns == right.columns && left.rows == right.rows && left.cssWidth == right.cssWidth

coverCrop :: Fn2 SourceSize DitherGrid Crop
coverCrop = mkFn2 \source grid ->
  let
    scale = min (source.width / toNumber grid.columns) (source.height / toNumber grid.rows)
    width = toNumber grid.columns * scale
    height = toNumber grid.rows * scale
  in
    { x: (source.width - width) / 2.0, y: (source.height - height) / 2.0, width, height }

revealProgress :: Fn2 (Option Number) Number Number
revealProgress = mkFn2 \maybeStarted timestamp -> case toMaybe maybeStarted of
  Nothing -> 0.0
  Just started -> min 1.0 (max 0.0 (timestamp - started) / revealDurationMilliseconds)

shouldDrawFrame :: Fn3 Boolean Number Number Boolean
shouldDrawFrame = mkFn3 \reduceMotion timestamp previousTimestamp ->
  -- Ditulis dengan `<=`: Iris mengompilasi `a >= b` menjadi `!(a < b)`, yang bernilai
  -- true untuk NaN (berbeda dari JS). `<` dan `<=` dikompilasi apa adanya.
  reduceMotion || frameIntervalMilliseconds <= timestamp - previousTimestamp
