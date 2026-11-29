module Site.Ffi.Head where

import EffectUI.Head (HeadEntry)
import Site.Ffi.Meta (JsonLd)

foreign import jsonLd :: JsonLd -> HeadEntry
