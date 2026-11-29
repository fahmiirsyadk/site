module Site.Ffi.BodyNode where

import EffectTS.Schema (Schema)
import EffectUI.Html (Attr)

foreign import data BodyNode :: Type

type BodyElement = { tag :: String, attrs :: Array Attr, children :: Array BodyNode }

foreign import bodySliceSchema :: Schema (Array BodyNode)

foreign import matchBodyNode :: forall a. (String -> a) -> (BodyElement -> a) -> BodyNode -> a
