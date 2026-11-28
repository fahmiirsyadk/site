module Site.HomeCommand
  ( ProfileMessage
  , ContributionsMessage
  , profileUrl
  , contributionsUrl
  , profileSchema
  , contributionsSchema
  , loadGitHubProfile
  , loadGitHubContributions
  ) where

import Prelude

import EffectTS (Eff, catchAll, tryPromise)
import EffectTS.Schema (Schema, decodeUnknown)
import EffectTS.TaggedUnion (TaggedUnion, tagged)
import Site.Browser (fetchJson)
import Site.GitHub (Contributions, Profile)

foreign import profileUrl :: String

foreign import contributionsUrl :: String

foreign import profileSchema :: Schema Profile

foreign import contributionsSchema :: Schema Contributions

type ProfileMessage = TaggedUnion
  ( "SucceededLoadGitHubProfile" :: { profile :: Profile }
  , "FailedLoadGitHubProfile" :: {}
  )

type ContributionsMessage = TaggedUnion
  ( "SucceededLoadGitHubContributions" :: { contributions :: Contributions }
  , "FailedLoadGitHubContributions" :: {}
  )

fetchDecoded
  :: forall a e r
   . String
  -> Schema a
  -> Eff ( "GitHubRequestFailed" :: { url :: String, reason :: String }, "SchemaError" :: { message :: String } | e ) r a
fetchDecoded url schema = do
  body <- tryPromise @"GitHubRequestFailed" (\reason -> { url, reason }) (fetchJson url)
  decodeUnknown schema body

loadGitHubProfile :: Eff () () ProfileMessage
loadGitHubProfile =
  map (\profile -> tagged @"SucceededLoadGitHubProfile" { profile })
    (fetchDecoded profileUrl profileSchema)
    # catchAll (\_ -> pure (tagged @"FailedLoadGitHubProfile" {}))

loadGitHubContributions :: Eff () () ContributionsMessage
loadGitHubContributions =
  map (\contributions -> tagged @"SucceededLoadGitHubContributions" { contributions })
    (fetchDecoded contributionsUrl contributionsSchema)
    # catchAll (\_ -> pure (tagged @"FailedLoadGitHubContributions" {}))
