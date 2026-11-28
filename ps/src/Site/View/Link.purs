module Site.View.Link
  ( internalLink
  ) where

import Prelude

import Data.Maybe (Maybe(..))
import Site.Config (internalLinkKey)
import Site.Html (Builder, H, Pointer, attr, element, onPointer)
import Site.Route (Route, routePath)

isPlainClick :: Pointer -> Boolean
isPlainClick click = click.button == 0 && not click.shift && not click.ctrl && not click.alt && not click.meta

internalLink :: forall m. H m -> (Route -> m) -> Route -> Builder m
internalLink h onFollow route =
  element "a" h
    # attr "href" (routePath route)
    # attr ("data-" <> internalLinkKey) "true"
    # onPointer "click" true (\click -> if isPlainClick click then Just (onFollow route) else Nothing)
