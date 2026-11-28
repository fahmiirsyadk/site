module Site.Ffi.Html where

import Data.Nullable (Nullable)
import Data.Void (Void)
import EffectTS.Stream (Stream)
import Site.Ffi.Dom (Element)

foreign import data H :: Type -> Type

foreign import data Builder :: Type -> Type

foreign import data Child :: Type -> Type

foreign import data Mount :: Type -> Type

foreign import data MountDef :: Type -> Type

type Attr = { name :: String, value :: String }

type Pointer = { button :: Int, shift :: Boolean, ctrl :: Boolean, alt :: Boolean, meta :: Boolean }

type Key = { key :: String }

foreign import elementImpl :: forall m. String -> H m -> Builder m

foreign import textImpl :: forall m. String -> Child m

foreign import emptyImpl :: forall m. Child m

foreign import nodeImpl :: forall m. Builder m -> Child m

foreign import classImpl :: forall m. String -> Builder m -> Builder m

foreign import attrImpl :: forall m. String -> String -> Builder m -> Builder m

foreign import attrsImpl :: forall m. Array Attr -> Builder m -> Builder m

foreign import styleImpl :: forall m. Array Attr -> Builder m -> Builder m

foreign import childrenImpl :: forall m. Array (Child m) -> Builder m -> Builder m

foreign import keyImpl :: forall m. String -> Builder m -> Builder m

foreign import idImpl :: forall m. String -> Builder m -> Builder m

foreign import onImpl :: forall m. String -> m -> Builder m -> Builder m

foreign import onPointerImpl :: forall m. String -> Boolean -> (Pointer -> Nullable m) -> Builder m -> Builder m

foreign import onKeyImpl :: forall m. String -> Boolean -> (Key -> Nullable m) -> Builder m -> Builder m

foreign import onMountImpl :: forall m. Mount m -> Builder m -> Builder m

foreign import mountStreamImpl :: forall a. String -> (Element -> Stream () () a) -> MountDef a

foreign import issueImpl :: forall a. MountDef a -> Mount a

foreign import issueSilentImpl :: forall m. MountDef Void -> Mount m

foreign import mapMountImpl :: forall a m. (a -> m) -> Mount a -> Mount m
