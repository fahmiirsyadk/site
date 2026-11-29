module Site.View.PostBody
  ( postSlice
  ) where

import Prelude

import Data.Array as Array
import EffectTS.Literal (literalLabel)
import EffectTS.TaggedUnion (case_, on)
import Site.Ffi.BodyNode (BodyElement, BodyNode(..))
import EffectUI.Html (attrs, children, element, node, text)
import EffectUI.Html (Child, H)

voidTags :: Array String
voidTags = [ "br", "hr", "img" ]

elementView :: forall m. H m -> BodyElement -> Child m
elementView h body =
  let
    tag = literalLabel body.tag
    builder = element tag h # attrs body.attrs
  in
    if Array.elem tag voidTags then node builder
    else node (builder # children (map (nodeView h) body.children))

nodeView :: forall m. H m -> BodyNode -> Child m
nodeView h (BodyNode body) =
  ( case_
      # on @"Text" (\{ text: content } -> text content)
      # on @"Element" (elementView h)
  ) body

postSlice :: forall m. H m -> Array BodyNode -> Array (Child m)
postSlice h = map (nodeView h)
