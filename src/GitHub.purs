module Site.GitHub
  ( Profile
  , Contributions
  , Activity
  , Status
  , recentSquares
  , activityOf
  , statusOf
  , profileUrl
  , contributionsUrl
  , profileSchema
  , contributionsSchema
  ) where

import Prelude

import Data.Array as Array
import Data.Function.Uncurried (Fn2, Fn3, mkFn2, mkFn3, runFn2)
import Data.Maybe (Maybe(..))
import EffectTS.Option (Option, toMaybe)
import EffectTS.Schema (Schema, array, number, struct)
import EffectTS.TaggedUnion (TaggedUnion, tagged)
import Site.Ffi.Config (githubUsername)

type Profile = { followers :: Number }

type Contributions =
  { total :: { lastYear :: Number }
  , contributions :: Array { level :: Number }
  }

type Activity =
  { contributions :: Number
  , followers :: Number
  , levels :: Array Number
  }

type Status = TaggedUnion
  ( "Loading" :: {}
  , "Failed" :: {}
  , "Ready" :: { activity :: Activity }
  )

recentSquares :: Int
recentSquares = 56

activityOf :: Fn2 Profile Contributions Activity
activityOf = mkFn2 \profile contributions ->
  let
    levels = map _.level contributions.contributions
  in
    { contributions: contributions.total.lastYear
    , followers: profile.followers
    , levels: Array.drop (Array.length levels - recentSquares) levels
    }

statusOf :: Fn3 (Option Profile) (Option Contributions) Boolean Status
statusOf = mkFn3 \profile contributions failed ->
  case toMaybe profile, toMaybe contributions of
    Just loadedProfile, Just loadedContributions ->
      tagged @"Ready" { activity: runFn2 activityOf loadedProfile loadedContributions }
    _, _ ->
      if failed then tagged @"Failed" {} else tagged @"Loading" {}

profileUrl :: String
profileUrl = "https://api.github.com/users/" <> githubUsername

contributionsUrl :: String
contributionsUrl = "https://github-contributions-api.jogruber.de/v4/" <> githubUsername <> "?y=last"

profileSchema :: Schema Profile
profileSchema = struct { followers: number }

contributionsSchema :: Schema Contributions
contributionsSchema = struct
  { total: struct { lastYear: number }
  , contributions: array (struct { level: number })
  }
