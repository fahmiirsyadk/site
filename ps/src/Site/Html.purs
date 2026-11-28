module Site.Html
  ( H
  , Builder
  , Child
  , Mount
  , MountDef
  , Attr
  , Pointer
  , Key
  , attribute
  , (:=)
  , element
  , text
  , empty
  , node
  , class_
  , attr
  , attrs
  , style
  , children
  , key
  , id
  , on
  , onPointer
  , onKey
  , onMount
  , mountStream
  , issue
  , issueSilent
  , mapMount
  , elementImpl
  , textImpl
  , emptyImpl
  , nodeImpl
  , classImpl
  , attrImpl
  , attrsImpl
  , styleImpl
  , childrenImpl
  , keyImpl
  , idImpl
  , onImpl
  , onPointerImpl
  , onKeyImpl
  , onMountImpl
  , mountStreamImpl
  , issueImpl
  , issueSilentImpl
  , mapMountImpl
  ) where

import Prelude

import Data.Maybe (Maybe)
import Data.Nullable (Nullable, toNullable)
import Data.Void (Void)
import EffectTS.Stream (Stream)
import Site.Dom (Element)

foreign import data H :: Type -> Type

foreign import data Builder :: Type -> Type

foreign import data Child :: Type -> Type

foreign import data Mount :: Type -> Type

foreign import data MountDef :: Type -> Type

type Attr = { name :: String, value :: String }

type Pointer = { button :: Int, shift :: Boolean, ctrl :: Boolean, alt :: Boolean, meta :: Boolean }

type Key = { key :: String }

attribute :: String -> String -> Attr
attribute name value = { name, value }

infix 4 attribute as :=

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

element :: forall m. String -> H m -> Builder m
element = elementImpl

text :: forall m. String -> Child m
text = textImpl

empty :: forall m. Child m
empty = emptyImpl

node :: forall m. Builder m -> Child m
node = nodeImpl

class_ :: forall m. String -> Builder m -> Builder m
class_ = classImpl

attr :: forall m. String -> String -> Builder m -> Builder m
attr = attrImpl

attrs :: forall m. Array Attr -> Builder m -> Builder m
attrs = attrsImpl

style :: forall m. Array Attr -> Builder m -> Builder m
style = styleImpl

children :: forall m. Array (Child m) -> Builder m -> Builder m
children = childrenImpl

key :: forall m. String -> Builder m -> Builder m
key = keyImpl

id :: forall m. String -> Builder m -> Builder m
id = idImpl

on :: forall m. String -> m -> Builder m -> Builder m
on = onImpl

onPointer :: forall m. String -> Boolean -> (Pointer -> Maybe m) -> Builder m -> Builder m
onPointer event preventDefault handler = onPointerImpl event preventDefault (handler >>> toNullable)

onKey :: forall m. String -> Boolean -> (Key -> Maybe m) -> Builder m -> Builder m
onKey event preventDefault handler = onKeyImpl event preventDefault (handler >>> toNullable)

onMount :: forall m. Mount m -> Builder m -> Builder m
onMount = onMountImpl

mountStream :: forall a. String -> (Element -> Stream () () a) -> MountDef a
mountStream = mountStreamImpl

issue :: forall a. MountDef a -> Mount a
issue = issueImpl

issueSilent :: forall m. MountDef Void -> Mount m
issueSilent = issueSilentImpl

mapMount :: forall a m. (a -> m) -> Mount a -> Mount m
mapMount = mapMountImpl
