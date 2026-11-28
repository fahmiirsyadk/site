module Site.Ffi.Route where

import EffectTS.Schema (Schema)
import EffectTS.TaggedUnion (TaggedUnion)
import Site.Ffi.Component (Command, Subscription)
import Site.Ffi.Post (Section)

foreign import data Route :: Type

type RouteCase = TaggedUnion
  ( "Home" :: {}
  , "Section" :: { section :: Section }
  , "Post" :: { section :: Section, slug :: String }
  , "NotFound" :: { rest :: String }
  )

foreign import routeSchema :: Schema Route

foreign import homeRoute :: Route

foreign import sectionRoute :: Section -> Route

foreign import postRoute :: Section -> String -> Route

foreign import routePath :: Route -> String

foreign import routeCase :: Route -> RouteCase

foreign import pushRoute :: forall m. Route -> Command m

foreign import routeSubscription :: forall m. Route -> (Route -> m) -> Subscription m
