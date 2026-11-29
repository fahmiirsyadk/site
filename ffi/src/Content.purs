module Site.Ffi.Content where

import Prelude

import Effect (Effect)
import EffectTS (Promise)
import EffectTS.Option (Option)
import Site.Ffi.BodyNode (BodyNode)
import Site.Ffi.Post (Section, Summary)

type Article =
  { slug :: String
  , title :: String
  , section :: Section
  , dateLabel :: String
  , banner :: Option String
  , toc :: Array { id :: String, label :: String, level :: Int }
  , slices :: Array (Array BodyNode)
  }

type Neighbors = { older :: Option Summary, newer :: Option Summary }

foreign import postSummaries :: Array Summary

foreign import findLoadedPost :: String -> Option Article

foreign import loadPostPromise :: String -> Effect (Promise Unit)
