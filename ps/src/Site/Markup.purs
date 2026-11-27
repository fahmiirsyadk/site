-- | Escape HTML untuk teks yang disisipkan ke markup (feed RSS, tag head).
-- |
-- | Dipakai dari TypeScript lewat `src/markup.ts`.
module Site.Markup
  ( escapeMarkup
  ) where

import Prelude

import Data.String (Pattern(..), Replacement(..), replaceAll)

-- | Urutan penggantian penting: `&` harus lebih dulu, supaya entitas yang baru dibuat
-- | tidak ikut di-escape lagi.
escapeMarkup :: String -> String
escapeMarkup =
  replaceAll (Pattern "'") (Replacement "&#39;")
    <<< replaceAll (Pattern "\"") (Replacement "&quot;")
    <<< replaceAll (Pattern ">") (Replacement "&gt;")
    <<< replaceAll (Pattern "<") (Replacement "&lt;")
    <<< replaceAll (Pattern "&") (Replacement "&amp;")
