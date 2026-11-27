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
  , on
  , case_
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

foreign import onImpl :: forall fields rest r a. String -> (Record fields -> a) -> (TaggedUnion rest -> a) -> TaggedUnion r -> a

foreign import caseImpl :: forall a. TaggedUnion () -> a

-- | Eliminator bertipe untuk satu varian, pasangan `tagged`. Bila `_tag` nilai sama dengan
-- | `tag`, `handler` menerima objeknya (record field; properti `_tag` ikut ada di runtime
-- | tapi tidak terlihat di tipe). Bila tidak, nilai diteruskan ke `rest`, yang menangani
-- | varian sisanya. Rangkai dari `case_`; compiler memeriksa semua varian tertangani:
-- |
-- | ```purescript
-- | describe :: Command -> String
-- | describe = case_
-- |   # on @"AdjustBy" (\{ delta } -> "adjust " <> show delta)
-- |   # on @"SelectAt" (\{ percent } -> "select " <> show percent)
-- | ```
-- |
-- | Varian tanpa field memakai `{}` sebagai recordnya. Bentuk runtime tidak diubah,
-- | jadi juga cocok untuk nilai `defineTaggedUnion` Foldkit.
on
  :: forall @tag fields rest r a
   . IsSymbol tag
  => Row.Cons tag (Record fields) rest r
  => (Record fields -> a)
  -> (TaggedUnion rest -> a)
  -> TaggedUnion r
  -> a
on = onImpl (reflectSymbol (Proxy :: Proxy tag))

-- | Dasar rantai `on`: tidak ada varian tersisa, jadi tidak pernah tercapai bila tipe
-- | nilai cocok (dilempar sebagai pengaman bila data dari luar membawa `_tag` asing).
case_ :: forall a. TaggedUnion () -> a
case_ = caseImpl
