module Site.Ffi.Route where

import Data.Nullable (Nullable)
import Site.Ffi.Post (Section)

foreign import data Route :: Type

foreign import homeRoute :: Route

foreign import sectionRoute :: Section -> Route

foreign import postRoute :: Section -> String -> Route

foreign import routePath :: Route -> String

foreign import activeSectionImpl :: Route -> Nullable Section
