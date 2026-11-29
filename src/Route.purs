module Site.Route
  ( activeSection
  , canonicalFor
  , notFoundPathOf
  , isSameRoute
  , siteRoutes
  ) where

import Prelude

import Data.Maybe (Maybe(..))
import EffectTS.Schema (equivalence)
import EffectTS.TaggedUnion (case_, on)
import Site.Config (siteUrl)
import Site.Ffi.Post (Section, Summary)
import Site.Post (allSections)
import Site.Ffi.Route (Route, homeRoute, postRoute, routeCase, routePath, routeSchema, sectionRoute)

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

siteRoutes :: Array Summary -> Array Route
siteRoutes posts =
  [ homeRoute ] <> map sectionRoute allSections <> map (\post -> postRoute post.section post.slug) posts
