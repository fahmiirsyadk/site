-- | Pergantian tema terang/gelap dan label tombolnya.
-- |
-- | Dipakai dari TypeScript lewat `src/theme.ts`. `Theme` (Schema), `decodeTheme`, dan
-- | `antiFlashScript` tetap di TypeScript.
module Site.Theme
  ( Theme
  , toggleTheme
  , toggleLabel
  ) where

import Prelude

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
