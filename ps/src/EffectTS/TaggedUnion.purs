-- | Tagged union bergaya Effect/Foldkit: di runtime `{ _tag: "<label>", ...fields }`,
-- | sama dengan bentuk `Schema.TaggedStruct` dan `defineTaggedUnion` dari Foldkit.
-- |
-- | ```purescript
-- | type Command = TaggedUnion ( "AdjustBy" :: { delta :: Int }, "SelectAt" :: { percent :: Int } )
-- | adjustBy :: Int -> Command
-- | adjustBy delta = tagged @"AdjustBy" { delta }
-- | ```
module EffectTS.TaggedUnion
  ( TaggedUnion
  , tagged
  ) where

import Data.Symbol (class IsSymbol, reflectSymbol)
import Prim.Row as Row
import Type.Proxy (Proxy(..))

foreign import data TaggedUnion :: Row Type -> Type

foreign import taggedImpl :: forall fields r. String -> Record fields -> TaggedUnion r

tagged
  :: forall @tag fields r' r
   . IsSymbol tag
  => Row.Cons tag (Record fields) r' r
  => Record fields
  -> TaggedUnion r
tagged = taggedImpl (reflectSymbol (Proxy :: Proxy tag))
