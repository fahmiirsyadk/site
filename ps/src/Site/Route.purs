module Site.Route
  ( Route
  , homeRoute
  , sectionRoute
  , postRoute
  , routePath
  , activeSection
  , activeSectionImpl
  ) where

import Data.Maybe (Maybe)
import Data.Nullable (Nullable, toMaybe)
import Site.Post (Section)

foreign import data Route :: Type

foreign import homeRoute :: Route

foreign import sectionRoute :: Section -> Route

foreign import postRoute :: Section -> String -> Route

foreign import routePath :: Route -> String

foreign import activeSectionImpl :: Route -> Nullable Section

activeSection :: Route -> Maybe Section
activeSection route = toMaybe (activeSectionImpl route)
