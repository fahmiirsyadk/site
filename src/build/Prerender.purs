module Site.Prerender
  ( prerenderRoutes
  , prerenderPaths
  , pageStatus
  ) where

import Prelude

import Data.Maybe (isJust)
import EffectTS.Option (toMaybe)
import EffectTS.TaggedUnion (case_, on)
import Site.Content (findPost, publishedPosts)
import Site.Route (Route, routePath, siteRoutes)

prerenderRoutes :: Array Route
prerenderRoutes = siteRoutes publishedPosts

prerenderPaths :: Array String
prerenderPaths = map routePath prerenderRoutes

pageStatus :: Route -> Int
pageStatus =
  case_
    # on @"Home" (\_ -> 200)
    # on @"Section" (\_ -> 200)
    # on @"Post" (\{ params: { section, slug } } -> if isJust (toMaybe (findPost section slug)) then 200 else 404)
    # on @"NotFound" (\_ -> 404)
