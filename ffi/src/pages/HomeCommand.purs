module Site.Ffi.HomeCommand where

import EffectTS.Schema (Schema)

type Profile = { followers :: Number }

type Contributions =
  { total :: { lastYear :: Number }
  , contributions :: Array { level :: Number }
  }

foreign import profileUrl :: String

foreign import contributionsUrl :: String

foreign import profileSchema :: Schema Profile

foreign import contributionsSchema :: Schema Contributions
