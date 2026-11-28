-- | Pergantian tema terang/gelap dan label tombolnya.
-- |
-- | Dipakai dari TypeScript lewat `src/theme.ts`. `Theme` (Schema) dan `antiFlashScript`
-- | tetap di TypeScript.
module Site.Theme
  ( Theme
  , toggleTheme
  , toggleLabel
  , themeOf
  ) where

import Prelude

import Data.Maybe (Maybe(..))
import Data.Unit (Unit)
import EffectTS.Literal (Literal, caseLiteral, literal, onLiteral)

-- | Runtime `"light"` atau `"dark"`, sama dengan `Theme` Schema di TS.
type Theme = Literal ( light :: Unit, dark :: Unit )

toggleTheme :: Theme -> Theme
toggleTheme =
  caseLiteral
    # onLiteral @"dark" (\_ -> literal @"light")
    # onLiteral @"light" (\_ -> literal @"dark")

-- | Nama tema yang dituju tombol.
toggleLabel :: Theme -> String
toggleLabel =
  caseLiteral
    # onLiteral @"dark" (\_ -> "Use light theme")
    # onLiteral @"light" (\_ -> "Use dark theme")

-- | Tema dari teks tersimpan; `Nothing` untuk teks lain.
themeOf :: String -> Maybe Theme
themeOf = case _ of
  "light" -> Just (literal @"light")
  "dark" -> Just (literal @"dark")
  _ -> Nothing
