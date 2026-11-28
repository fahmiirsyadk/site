module Site.Route
  ( activeSection
  ) where

import Data.Maybe (Maybe)
import Data.Nullable (toMaybe)
import Site.Ffi.Post (Section)
import Site.Ffi.Route (Route, activeSectionImpl)

activeSection :: Route -> Maybe Section
activeSection route = toMaybe (activeSectionImpl route)
