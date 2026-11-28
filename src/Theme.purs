module Site.Theme
  ( Theme
  , toggleTheme
  , toggleLabel
  , themeOf
  , themeSchema
  ) where

import Prelude

import Data.Maybe (Maybe(..))
import Data.Unit (Unit)
import EffectTS.Literal (Literal, caseLiteral, literal, onLiteral)
import EffectTS.Schema (Schema, literals)

type Theme = Literal ( light :: Unit, dark :: Unit )

toggleTheme :: Theme -> Theme
toggleTheme =
  caseLiteral
    # onLiteral @"dark" (\_ -> literal @"light")
    # onLiteral @"light" (\_ -> literal @"dark")

toggleLabel :: Theme -> String
toggleLabel =
  caseLiteral
    # onLiteral @"dark" (\_ -> "Use light theme")
    # onLiteral @"light" (\_ -> "Use dark theme")

themeOf :: String -> Maybe Theme
themeOf = case _ of
  "light" -> Just (literal @"light")
  "dark" -> Just (literal @"dark")
  _ -> Nothing

themeSchema :: Schema Theme
themeSchema = literals @( light :: Unit, dark :: Unit )
