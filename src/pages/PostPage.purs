module Site.PostPage
  ( PostPageProps
  , PostLoad
  , PostPageModel
  , PostPageMessage
  , PostPageEvents
  , postPageProps
  , postPageModel
  , postPageMessage
  , postPageEvents
  , fragmentOf
  , loadPost
  , readFragment
  , scrollToFragment
  , scrollToReadingProgress
  , copyLink
  , waitBeforeCopyReset
  , postReveal
  , postPage
  ) where

import Prelude

import Data.Function.Uncurried (runFn2)
import Data.Int (toNumber)
import Data.Maybe (Maybe(..), fromMaybe, isJust, maybe)
import Data.Nullable (Nullable, notNull, null, toMaybe) as Nullable
import Data.String.CodeUnits as CodeUnits
import Data.Unit (Unit)
import Effect.Class (liftEffect)
import EffectTS (Eff, sleep)
import EffectTS.Literal (Literal, literal)
import EffectTS.Option (none, toMaybe)
import EffectTS.Schema (Schema, boolean, int, literals, nullOr, string, struct, taggedUnion)
import EffectTS.Stream (drop, tick)
import EffectTS.TaggedUnion (TaggedUnion, case_, on, tagged)
import JSURI (decodeURIComponent)
import Site.Browser (locationHash, promiseOutcome)
import EffectUI.Component (emit, run, stay)
import Site.Dom (afterPaint)
import Site.Ffi.Browser (revealElement, writeClipboard)
import EffectUI.Component (CommandDef, Component, Current, Next, Subscription, command, component, issue, issuePlain, plainCommand, silent, subscription)
import Site.Ffi.Config (postSliceMilliseconds)
import Site.Content (neighboringPosts)
import Site.Ffi.Content (findLoadedPost, loadPostPromise)
import EffectUI.Html (Child, H)
import Site.Ffi.Post (Summary, summarySchema)
import Site.Ffi.Route (Route, postRoute, routeSchema)
import EffectUI.Html (node)
import Site.Post (CopyState, CopyStatus, PostReveal, copyStateSchema, isRevealPending, postRevealSchema, revealNextSlice)
import Site.Reading (ProgressCommand, ReadingProgress, clampPercent, emptyReadingProgress, progressCommandSchema, readingProgressSchema)
import Site.ReadingBrowser as ReadingBrowser
import Site.Route (canonicalFor)
import Site.View.Post (postView)

type PostPageProps = { summary :: Summary, initialReveal :: Boolean }

type PostLoad = Literal ( "Loading" :: Unit, "Loaded" :: Unit, "Failed" :: Unit )

type PostPageModel =
  { load :: PostLoad
  , reveal :: PostReveal
  , reading :: ReadingProgress
  , copy :: CopyState
  }

type PostPageMessage = TaggedUnion
  ( "SucceededLoadPost" :: {}
  , "FailedLoadPost" :: {}
  , "CompletedReadFragment" :: { fragment :: Nullable.Nullable String }
  , "ElapsedPostSliceInterval" :: {}
  , "UpdatedReadingProgress" :: { progress :: ReadingProgress }
  , "PressedReadingProgressKey" :: { command :: ProgressCommand }
  , "ClickedReadingTick" :: { percent :: Int }
  , "ClickedCopyLink" :: {}
  , "SucceededCopyLink" :: { revision :: Int }
  , "FailedCopyLink" :: { revision :: Int }
  , "CompletedWaitBeforeCopyReset" :: { revision :: Int }
  , "ClickedInternalLink" :: { route :: Route }
  )

type PostPageEvents = TaggedUnion ( "RequestedNavigation" :: { route :: Route } )

postPageProps :: Schema PostPageProps
postPageProps = struct { summary: summarySchema, initialReveal: boolean }

postLoadSchema :: Schema PostLoad
postLoadSchema = literals @( "Loading" :: Unit, "Loaded" :: Unit, "Failed" :: Unit )

postPageModel :: Schema PostPageModel
postPageModel = struct
  { load: postLoadSchema
  , reveal: postRevealSchema
  , reading: readingProgressSchema
  , copy: copyStateSchema
  }

postPageMessage :: Schema PostPageMessage
postPageMessage = taggedUnion
  { "SucceededLoadPost": {}
  , "FailedLoadPost": {}
  , "CompletedReadFragment": { fragment: nullOr string }
  , "ElapsedPostSliceInterval": {}
  , "UpdatedReadingProgress": { progress: readingProgressSchema }
  , "PressedReadingProgressKey": { command: progressCommandSchema }
  , "ClickedReadingTick": { percent: int }
  , "ClickedCopyLink": {}
  , "SucceededCopyLink": { revision: int }
  , "FailedCopyLink": { revision: int }
  , "CompletedWaitBeforeCopyReset": { revision: int }
  , "ClickedInternalLink": { route: routeSchema }
  }

postPageEvents :: Schema PostPageEvents
postPageEvents = taggedUnion { "RequestedNavigation": { route: routeSchema } }

copyResetMilliseconds :: Number
copyResetMilliseconds = 2000.0

fragmentOf :: String -> Nullable.Nullable String
fragmentOf hash =
  let
    raw = CodeUnits.drop 1 hash
    id = fromMaybe raw (decodeURIComponent raw)
  in
    if id == "" then Nullable.null else Nullable.notNull id

loadPost :: CommandDef { slug :: String } PostPageMessage
loadPost =
  command "LoadPost" (struct { slug: string }) \{ slug } ->
    promiseOutcome (\_ -> tagged @"SucceededLoadPost" {}) (tagged @"FailedLoadPost" {})
      (loadPostPromise slug)

readFragment :: CommandDef {} PostPageMessage
readFragment =
  plainCommand "ReadFragment" do
    hash <- liftEffect locationHash
    pure (tagged @"CompletedReadFragment" { fragment: fragmentOf hash })

scrollToFragment :: CommandDef { id :: String } Unit
scrollToFragment =
  command "ScrollToFragment" (struct { id: string }) \{ id } ->
    afterPaint *> liftEffect (revealElement id)

scrollToReadingProgress :: CommandDef { percent :: Int } Unit
scrollToReadingProgress =
  command "ScrollToReadingProgress" (struct { percent: int }) \{ percent } ->
    ReadingBrowser.scrollToReadingProgress (toNumber percent)

copyLink :: CommandDef { url :: String, revision :: Int } PostPageMessage
copyLink =
  command "CopyLink" (struct { url: string, revision: int }) \{ url, revision } ->
    promiseOutcome (\_ -> tagged @"SucceededCopyLink" { revision })
      (tagged @"FailedCopyLink" { revision })
      (writeClipboard url)

waitBeforeCopyReset :: CommandDef { revision :: Int } PostPageMessage
waitBeforeCopyReset =
  command "WaitBeforeCopyReset" (struct { revision: int }) \{ revision } ->
    sleep copyResetMilliseconds $> tagged @"CompletedWaitBeforeCopyReset" { revision }

postReveal :: Subscription PostPageMessage
postReveal =
  subscription "postReveal"
    ( tick postSliceMilliseconds
        # drop 1
        # map (\_ -> tagged @"ElapsedPostSliceInterval" {})
    )

type Step = Next PostPageModel PostPageMessage PostPageEvents

type Here = Current PostPageProps PostPageModel

openingReveal :: Boolean -> PostReveal
openingReveal initialReveal
  | initialReveal = tagged @"Revealing" { shown: 1 }
  | otherwise = tagged @"Complete" {}

notCopied :: CopyStatus
notCopied = tagged @"NotCopied" {}

init :: PostPageProps -> Step
init props =
  if not loaded then stay model # run (issue loadPost { slug: props.summary.slug })
  else if props.initialReveal then stay model # run (issuePlain readFragment)
  else stay model
  where
  loaded = isJust (toMaybe (findLoadedPost props.summary.slug))
  model =
    { load: if loaded then literal @"Loaded" else literal @"Loading"
    , reveal: openingReveal props.initialReveal
    , reading: emptyReadingProgress
    , copy: { status: notCopied, revision: 0 }
    }

scrollReadingTo :: Int -> Step -> Step
scrollReadingTo percent =
  run (silent (issue scrollToReadingProgress { percent: clampPercent (toNumber percent) }))

update :: Here -> PostPageMessage -> Step
update { model, props } =
  case_
    # on @"SucceededLoadPost" (\_ -> stay model { load = literal @"Loaded" } # run (issuePlain readFragment))
    # on @"FailedLoadPost" (\_ -> stay model { load = literal @"Failed" })
    # on @"CompletedReadFragment" (\{ fragment } -> completedReadFragment fragment)
    # on @"ElapsedPostSliceInterval" (\_ -> elapsedSlice)
    # on @"UpdatedReadingProgress" (\{ progress } -> stay model { reading = progress })
    # on @"PressedReadingProgressKey" (\{ command: key } -> stay model # scrollReadingTo (target key))
    # on @"ClickedReadingTick" (\{ percent } -> stay model # scrollReadingTo percent)
    # on @"ClickedCopyLink" (\_ -> clickedCopyLink)
    # on @"SucceededCopyLink" (\{ revision } -> whenCurrent revision (stay (withStatus (tagged @"Copied" {})) # run (issue waitBeforeCopyReset { revision })))
    # on @"FailedCopyLink" (\{ revision } -> whenCurrent revision (stay (withStatus notCopied)))
    # on @"CompletedWaitBeforeCopyReset" (\{ revision } -> whenCurrent revision (stay (withStatus notCopied)))
    # on @"ClickedInternalLink" (\{ route } -> stay model # emit (tagged @"RequestedNavigation" { route }))
  where
  completedReadFragment fragment = case Nullable.toMaybe fragment of
    Nothing -> stay model
    Just id ->
      stay model { reveal = tagged @"Complete" {} }
        # run (silent (issue scrollToFragment { id }))
  elapsedSlice =
    maybe (stay model)
      (\post -> stay model { reveal = runFn2 revealNextSlice model.reveal post.slices })
      (toMaybe (findLoadedPost props.summary.slug))
  target =
    case_
      # on @"AdjustBy" (\{ delta } -> model.reading.percent + delta)
      # on @"SelectAt" (\{ percent } -> percent)
  clickedCopyLink =
    let
      revision = model.copy.revision + 1
    in
      stay model { copy = { status: notCopied, revision } }
        # run (issue copyLink { url: canonicalFor (postRoute props.summary.section props.summary.slug), revision })
  withStatus status = model { copy = model.copy { status = status } }
  whenCurrent revision next
    | model.copy.revision == revision = next
    | otherwise = stay model

isRevealing :: Here -> Boolean
isRevealing { model, props } =
  model.load == literal @"Loaded"
    && maybe false (\post -> runFn2 isRevealPending model.reveal post.slices) (toMaybe (findLoadedPost props.summary.slug))

subscriptions :: Here -> Array (Subscription PostPageMessage)
subscriptions here
  | isRevealing here = [ postReveal ]
  | otherwise = []

view :: H PostPageMessage -> Here -> Child PostPageMessage
view h { model, props } =
  node
    ( postView h
        { navigate: \route -> tagged @"ClickedInternalLink" { route }
        , clickedTick: \percent -> tagged @"ClickedReadingTick" { percent }
        , pressedKey: \key -> tagged @"PressedReadingProgressKey" { command: key }
        , clickedCopyLink: tagged @"ClickedCopyLink" {}
        , updatedProgress: \progress -> tagged @"UpdatedReadingProgress" { progress }
        }
        model
        props.summary
        (neighboringPosts props.summary)
        (if model.load == literal @"Loaded" then findLoadedPost props.summary.slug else none)
    )

postPage :: Component PostPageProps PostPageModel PostPageMessage PostPageEvents
postPage = component
  { name: "PostPage"
  , props: Nullable.notNull postPageProps
  , model: postPageModel
  , message: postPageMessage
  , events: Nullable.notNull postPageEvents
  , restore: Nullable.null
  , init
  , update
  , subscriptions: Nullable.notNull subscriptions
  , head: Nullable.null
  , view
  }
