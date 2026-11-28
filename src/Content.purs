module Site.Content
  ( publishedOf
  , postsInSection
  , findPost
  , neighboringPosts
  ) where

import Prelude

import Data.Array as Array
import Data.Function.Uncurried (Fn2, Fn3, mkFn2, mkFn3)
import Data.Maybe (Maybe(..))
import EffectTS.Option (Option, fromMaybe)
import Site.Post (newestSorted, oldestSorted)
import Site.Ffi.Post (Section, Summary)

publishedOf :: Array Summary -> Array Summary
publishedOf = newestSorted

postsInSection :: Fn2 (Array Summary) Section (Array Summary)
postsInSection = mkFn2 \posts section ->
  Array.filter (\summary -> summary.section == section) posts

findPost :: Fn3 (Array Summary) Section String (Option Summary)
findPost = mkFn3 \posts section slug ->
  fromMaybe (Array.find (\summary -> summary.section == section && summary.slug == slug) posts)

neighboringPosts
  :: Fn2 (Array Summary) Summary { older :: Option Summary, newer :: Option Summary }
neighboringPosts = mkFn2 \posts post ->
  let
    siblings = oldestSorted (Array.filter (\summary -> summary.section == post.section) posts)
    position = Array.findIndex (\summary -> summary.slug == post.slug) siblings
    near offset = case position of
      Just index -> Array.index siblings (index + offset)
      Nothing -> Nothing
  in
    { older: fromMaybe (near (-1)), newer: fromMaybe (near 1) }
