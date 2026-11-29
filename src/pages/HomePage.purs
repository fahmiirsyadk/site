module Site.HomePage
  ( HomePageModel
  , HomePageMessage
  , HomePageEvents
  , homePageModel
  , homePageMessage
  , homePageEvents
  , loadGitHubProfile
  , loadGitHubContributions
  , homePage
  ) where

import Prelude

import Data.Function.Uncurried (runFn3)
import Data.Maybe (isJust)
import Data.Nullable (notNull, null)
import EffectTS (Eff, catchAll, tryPromise)
import EffectTS.Option (Option, none, some, toMaybe)
import EffectTS.Schema (Schema, boolean, decodeUnknown, option, struct, taggedUnion)
import EffectTS.TaggedUnion (TaggedUnion, case_, on, tagged)
import EffectUI.Component (emit, run, stay)
import Site.Ffi.Browser (fetchJson)
import EffectUI.Component (CommandDef, Component, Current, Next, component, issuePlain, plainCommand)
import Site.Content (publishedPosts)
import EffectUI.Html (Child, H)
import Site.Ffi.Route (Route, routeSchema)
import Site.GitHub (Contributions, Profile, contributionsSchema, contributionsUrl, profileSchema, profileUrl, statusOf)
import EffectUI.Html (node)
import Site.View.Home (homeView)

type HomePageModel =
  { gitHubProfile :: Option Profile
  , gitHubContributions :: Option Contributions
  , gitHubFailed :: Boolean
  , gitHubRequested :: Boolean
  }

type HomePageMessage = TaggedUnion
  ( "EngagedGitHubPreview" :: {}
  , "SucceededLoadGitHubProfile" :: { profile :: Profile }
  , "FailedLoadGitHubProfile" :: {}
  , "SucceededLoadGitHubContributions" :: { contributions :: Contributions }
  , "FailedLoadGitHubContributions" :: {}
  , "ClickedInternalLink" :: { route :: Route }
  )

type HomePageEvents = TaggedUnion ( "RequestedNavigation" :: { route :: Route } )

homePageModel :: Schema HomePageModel
homePageModel = struct
  { gitHubProfile: option profileSchema
  , gitHubContributions: option contributionsSchema
  , gitHubFailed: boolean
  , gitHubRequested: boolean
  }

homePageMessage :: Schema HomePageMessage
homePageMessage = taggedUnion
  { "EngagedGitHubPreview": {}
  , "SucceededLoadGitHubProfile": { profile: profileSchema }
  , "FailedLoadGitHubProfile": {}
  , "SucceededLoadGitHubContributions": { contributions: contributionsSchema }
  , "FailedLoadGitHubContributions": {}
  , "ClickedInternalLink": { route: routeSchema }
  }

homePageEvents :: Schema HomePageEvents
homePageEvents = taggedUnion { "RequestedNavigation": { route: routeSchema } }

fetchDecoded
  :: forall a e r
   . String
  -> Schema a
  -> Eff ( "GitHubRequestFailed" :: { url :: String, reason :: String }, "SchemaError" :: { message :: String } | e ) r a
fetchDecoded url schema = do
  body <- tryPromise @"GitHubRequestFailed" (\reason -> { url, reason }) (fetchJson url)
  decodeUnknown schema body

loadGitHubProfile :: CommandDef {} HomePageMessage
loadGitHubProfile =
  plainCommand "LoadGitHubProfile"
    ( map (\profile -> tagged @"SucceededLoadGitHubProfile" { profile })
        (fetchDecoded profileUrl profileSchema)
        # catchAll (\_ -> pure (tagged @"FailedLoadGitHubProfile" {}))
    )

loadGitHubContributions :: CommandDef {} HomePageMessage
loadGitHubContributions =
  plainCommand "LoadGitHubContributions"
    ( map (\contributions -> tagged @"SucceededLoadGitHubContributions" { contributions })
        (fetchDecoded contributionsUrl contributionsSchema)
        # catchAll (\_ -> pure (tagged @"FailedLoadGitHubContributions" {}))
    )

type Step = Next HomePageModel HomePageMessage HomePageEvents

initialModel :: HomePageModel
initialModel =
  { gitHubProfile: none
  , gitHubContributions: none
  , gitHubFailed: false
  , gitHubRequested: false
  }

restore :: HomePageModel -> HomePageModel
restore model =
  model
    { gitHubRequested =
        model.gitHubFailed
          || (isJust (toMaybe model.gitHubProfile) && isJust (toMaybe model.gitHubContributions))
    }

update :: Current {} HomePageModel -> HomePageMessage -> Step
update { model } =
  case_
    # on @"EngagedGitHubPreview" (\_ -> engaged)
    # on @"SucceededLoadGitHubProfile" (\{ profile } -> stay model { gitHubProfile = some profile })
    # on @"FailedLoadGitHubProfile" (\_ -> stay model { gitHubFailed = true })
    # on @"SucceededLoadGitHubContributions" (\{ contributions } -> stay model { gitHubContributions = some contributions })
    # on @"FailedLoadGitHubContributions" (\_ -> stay model { gitHubFailed = true })
    # on @"ClickedInternalLink" (\{ route } -> stay model # emit (tagged @"RequestedNavigation" { route }))
  where
  engaged
    | model.gitHubRequested = stay model
    | otherwise =
        stay model { gitHubRequested = true }
          # run (issuePlain loadGitHubProfile)
          # run (issuePlain loadGitHubContributions)

view :: H HomePageMessage -> Current {} HomePageModel -> Child HomePageMessage
view h { model } =
  node
    ( homeView h
        { navigate: \route -> tagged @"ClickedInternalLink" { route }
        , engagedGitHubPreview: tagged @"EngagedGitHubPreview" {}
        }
        publishedPosts
        (runFn3 statusOf model.gitHubProfile model.gitHubContributions model.gitHubFailed)
    )

homePage :: Component {} HomePageModel HomePageMessage HomePageEvents
homePage = component
  { name: "HomePage"
  , props: null
  , model: homePageModel
  , message: homePageMessage
  , events: notNull homePageEvents
  , restore: notNull restore
  , init: \_ -> stay initialModel
  , update
  , subscriptions: null
  , head: null
  , view
  }
