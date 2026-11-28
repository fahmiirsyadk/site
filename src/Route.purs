module Site.Route
  ( activeSection
  , canonicalFor
  , notFoundPathOf
  , isSameRoute
  ) where

import Prelude

import Data.Maybe (Maybe(..))
import EffectTS.Schema (equivalence)
import EffectTS.TaggedUnion (case_, on)
import Site.Ffi.Meta (siteUrl)
import Site.Ffi.Post (Section)
import Site.Ffi.Route (Route, routeCase, routePath, routeSchema)

activeSection :: Route -> Maybe Section
activeSection route = sectionOf (routeCase route)
  where
  sectionOf =
    case_
      # on @"Home" (\_ -> Nothing)
      # on @"Section" (\{ section } -> Just section)
      # on @"Post" (\{ section } -> Just section)
      # on @"NotFound" (\_ -> Nothing)

canonicalFor :: Route -> String
canonicalFor route = siteUrl <> routePath route

notFoundPathOf :: Route -> String
notFoundPathOf route = pathOf (routeCase route)
  where
  pathOf =
    case_
      # on @"Home" (\_ -> "/")
      # on @"Section" (\_ -> routePath route)
      # on @"Post" (\_ -> routePath route)
      # on @"NotFound" (\{ rest } -> "/" <> rest)

isSameRoute :: Route -> Route -> Boolean
isSameRoute = equivalence routeSchema
