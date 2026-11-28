module Site.Hollow.Rounding
  ( roundHalfEven
  ) where

import Prelude

import Data.Number (floor, (%))

roundHalfEven :: Number -> Number
roundHalfEven value =
  if 0.5 < fraction then base + 1.0
  else if fraction < 0.5 then base
  else if base % 2.0 == 0.0 then base
  else base + 1.0
  where
  base = floor value
  fraction = value - base
