module Site.Route
  ( Route
  , appRoutes
  , routeSchema
  , homeRoute
  , sectionRoute
  , postRoute
  , routePath
  , parseRoute
  , pushRoute
  , routeSubscription
  , activeSection
  , canonicalFor
  , notFoundPathOf
  , isSameRoute
  , siteRoutes
  ) where

import Prelude

import Data.Maybe (Maybe(..))
import EffectTS.Option (Option)
import EffectTS.Schema (Schema, equivalence, string)
import EffectTS.TaggedUnion (TaggedUnion, case_, on)
import EffectUI.Component (Command, Subscription)
import EffectUI.Route (Routes, catchAll, make, parse, path, print, push, route, schema, subscription, union)
import Site.Config (siteUrl)
import Site.Ffi.Post (Section, Summary)
import Site.Post (allSections, sectionSchema)

type Route = TaggedUnion
  ( "Home" :: { params :: {}, search :: {} }
  , "Section" :: { params :: { section :: Section }, search :: {} }
  , "Post" :: { params :: { section :: Section, slug :: String }, search :: {} }
  , "NotFound" :: { params :: { "*" :: String }, search :: {} }
  )

appRoutes :: Routes Route
appRoutes = union
  { "Home": path "/"
  , "Section": make "/:section" { section: sectionSchema }
  , "Post": make "/:section/:slug" { section: sectionSchema, slug: string }
  , "NotFound": catchAll "/*"
  }

routeSchema :: Schema Route
routeSchema = schema appRoutes

homeRoute :: Route
homeRoute = route @"Home" appRoutes {}

sectionRoute :: Section -> Route
sectionRoute section = route @"Section" appRoutes { section }

postRoute :: Section -> String -> Route
postRoute section slug = route @"Post" appRoutes { section, slug }

routePath :: Route -> String
routePath = print appRoutes

parseRoute :: String -> Option Route
parseRoute = parse appRoutes

pushRoute :: forall m. Route -> Command m
pushRoute = push appRoutes

routeSubscription :: forall m. Route -> (Route -> m) -> Subscription m
routeSubscription = subscription appRoutes

activeSection :: Route -> Maybe Section
activeSection =
  case_
    # on @"Home" (\_ -> Nothing)
    # on @"Section" (\{ params: { section } } -> Just section)
    # on @"Post" (\{ params: { section } } -> Just section)
    # on @"NotFound" (\_ -> Nothing)

canonicalFor :: Route -> String
canonicalFor route' = siteUrl <> routePath route'

notFoundPathOf :: Route -> String
notFoundPathOf route' =
  ( case_
      # on @"Home" (\_ -> "/")
      # on @"Section" (\_ -> routePath route')
      # on @"Post" (\_ -> routePath route')
      # on @"NotFound" (\{ params } -> "/" <> params."*")
  ) route'

isSameRoute :: Route -> Route -> Boolean
isSameRoute = equivalence routeSchema

siteRoutes :: Array Summary -> Array Route
siteRoutes posts =
  [ homeRoute ] <> map sectionRoute allSections <> map (\post -> postRoute post.section post.slug) posts
