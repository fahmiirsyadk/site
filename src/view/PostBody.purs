module Site.View.PostBody
  ( postSlice
  ) where

import Prelude

import Data.Array as Array
import Site.Ffi.BodyNode (BodyElement, BodyNode, matchBodyNode)
import EffectUI.Html (attrs, children, element, node, text)
import EffectUI.Html (Child, H)

voidTags :: Array String
voidTags = [ "br", "hr", "img" ]

elementView :: forall m. H m -> BodyElement -> Child m
elementView h body =
  let
    builder = element body.tag h # attrs body.attrs
  in
    if Array.elem body.tag voidTags then node builder
    else node (builder # children (map (nodeView h) body.children))

nodeView :: forall m. H m -> BodyNode -> Child m
nodeView h = matchBodyNode text (elementView h)

postSlice :: forall m. H m -> Array BodyNode -> Array (Child m)
postSlice h = map (nodeView h)
