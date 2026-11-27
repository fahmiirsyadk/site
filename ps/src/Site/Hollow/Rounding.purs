-- | Pembulatan setengah-ke-genap (banker's rounding) untuk koordinat mesh dan ukuran canvas.
-- |
-- | Dipakai dari TypeScript lewat `src/hollow/rounding.ts`.
module Site.Hollow.Rounding
  ( roundHalfEven
  ) where

import Prelude

import Data.Number (floor, (%))

-- | Sama seperti versi JavaScript: `%` pada `Number` memakai sisa JS (bukan `mod`
-- | Euclidean), jadi bilangan negatif dan NaN/Infinity ikut perilaku aslinya.
roundHalfEven :: Number -> Number
roundHalfEven value =
  if 0.5 < fraction then base + 1.0
  else if fraction < 0.5 then base
  else if base % 2.0 == 0.0 then base
  else base + 1.0
  where
  base = floor value
  fraction = value - base
