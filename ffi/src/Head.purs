module Site.Ffi.Head where

import EffectUI.Head (HeadEntry)
import Site.Ffi.Meta (JsonLd)

foreign import githubProfileUrl :: String

foreign import siteName :: String

foreign import jsonLd :: JsonLd -> HeadEntry
