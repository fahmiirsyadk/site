-- | Status kartu GitHub di halaman depan, dari profil dan kontribusi yang sudah dimuat.
-- |
-- | Dipakai dari TypeScript lewat `src/github.ts`. Schema (`GitHubProfile`,
-- | `GitHubContributions`, `GitHubStatus`) tetap di TypeScript; tipe di sini bentuknya.
module Site.GitHub
  ( Profile
  , Contributions
  , Activity
  , Status
  , recentSquares
  , activityOf
  , statusOf
  ) where

import Prelude

import Data.Array as Array
import Data.Function.Uncurried (Fn2, Fn3, mkFn2, mkFn3, runFn2)
import Data.Maybe (Maybe(..))
import EffectTS.Option (Option, toMaybe)
import EffectTS.TaggedUnion (TaggedUnion, tagged)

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

-- | Runtime `{ _tag, ...fields }`, sama dengan `GitHubStatus` (`UiSchema.TaggedEnum`) di TS.
type Status = TaggedUnion
  ( "Loading" :: {}
  , "Failed" :: {}
  , "Ready" :: { activity :: Activity }
  )

-- | Jumlah kotak aktivitas terakhir yang digambar.
recentSquares :: Int
recentSquares = 56

-- | `levels` hanya `recentSquares` hari terakhir.
activityOf :: Fn2 Profile Contributions Activity
activityOf = mkFn2 \profile contributions ->
  let
    levels = map _.level contributions.contributions
  in
    { contributions: contributions.total.lastYear
    , followers: profile.followers
    , levels: Array.drop (Array.length levels - recentSquares) levels
    }

-- | `Ready` begitu keduanya ada; sebelum itu `Failed` bila salah satu gagal, atau `Loading`.
statusOf :: Fn3 (Option Profile) (Option Contributions) Boolean Status
statusOf = mkFn3 \profile contributions failed ->
  case toMaybe profile, toMaybe contributions of
    Just loadedProfile, Just loadedContributions ->
      tagged @"Ready" { activity: runFn2 activityOf loadedProfile loadedContributions }
    _, _ ->
      if failed then tagged @"Failed" {} else tagged @"Loading" {}
