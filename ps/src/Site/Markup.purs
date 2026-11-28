module Site.Markup
  ( escapeMarkup
  , escapeHtml
  ) where

import Prelude

import Data.String (Pattern(..), Replacement(..), replaceAll)

escapeMarkup :: String -> String
escapeMarkup =
  replaceAll (Pattern "'") (Replacement "&#39;")
    <<< replaceAll (Pattern "\"") (Replacement "&quot;")
    <<< replaceAll (Pattern ">") (Replacement "&gt;")
    <<< replaceAll (Pattern "<") (Replacement "&lt;")
    <<< replaceAll (Pattern "&") (Replacement "&amp;")

escapeHtml :: String -> String
escapeHtml =
  replaceAll (Pattern "\"") (Replacement "&quot;")
    <<< replaceAll (Pattern ">") (Replacement "&gt;")
    <<< replaceAll (Pattern "<") (Replacement "&lt;")
    <<< replaceAll (Pattern "&") (Replacement "&amp;")
