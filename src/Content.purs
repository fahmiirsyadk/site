module Site.Content
  ( publishedPosts
  , postsInSection
  , findPost
  , neighboringPosts
  ) where

import Prelude

import Data.Array as Array
import Data.Maybe (Maybe(..))
import EffectTS.Option (Option, fromMaybe)
import Site.Ffi.Content (Neighbors, postSummaries)
import Site.Ffi.Post (Section, Summary)
import Site.Post (newestSorted, oldestSorted)

publishedPosts :: Array Summary
publishedPosts = newestSorted postSummaries

postsInSection :: Section -> Array Summary
postsInSection section =
  Array.filter (\summary -> summary.section == section) publishedPosts

findPost :: Section -> String -> Option Summary
findPost section slug =
  fromMaybe (Array.find (\summary -> summary.section == section && summary.slug == slug) publishedPosts)

neighboringPosts :: Summary -> Neighbors
neighboringPosts post =
  let
    siblings = oldestSorted (Array.filter (\summary -> summary.section == post.section) publishedPosts)
    position = Array.findIndex (\summary -> summary.slug == post.slug) siblings
    near offset = case position of
      Just index -> Array.index siblings (index + offset)
      Nothing -> Nothing
  in
    { older: fromMaybe (near (-1)), newer: fromMaybe (near 1) }
