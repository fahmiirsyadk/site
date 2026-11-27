-- | `Option` dari Effect-TS, nilai Effect yang asli di runtime: `{ _tag: "Some", value }` / `{ _tag: "None" }`.
-- | Logika di PureScript tetap memakai `Maybe`; konversi hanya di batas ke TypeScript.
module EffectTS.Option
  ( Option
  , some
  , none
  , fromMaybe
  , toMaybe
  ) where

import Data.Maybe (Maybe(..), maybe)

foreign import data Option :: Type -> Type

foreign import some :: forall a. a -> Option a
foreign import none :: forall a. Option a
foreign import matchImpl :: forall a r. r -> (a -> r) -> Option a -> r

fromMaybe :: forall a. Maybe a -> Option a
fromMaybe = maybe none some

toMaybe :: forall a. Option a -> Maybe a
toMaybe = matchImpl Nothing Just
