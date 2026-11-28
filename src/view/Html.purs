module Site.Html
  ( attribute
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
  ) where

import Prelude

import Data.Maybe (Maybe)
import Data.Nullable (toNullable)
import Data.Void (Void)
import EffectTS.Stream (Stream)
import Site.Ffi.Dom (Element)
import Site.Ffi.Html (Attr, Builder, Child, H, Key, Mount, MountDef, Pointer, attrImpl, attrsImpl, childrenImpl, classImpl, elementImpl, emptyImpl, idImpl, issueImpl, issueSilentImpl, keyImpl, mapMountImpl, mountStreamImpl, nodeImpl, onImpl, onKeyImpl, onMountImpl, onPointerImpl, styleImpl, textImpl)

attribute :: String -> String -> Attr
attribute name value = { name, value }

infix 4 attribute as :=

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
