module Site.App
  ( AppProps
  , AppModel
  , AppMessage
  , appProps
  , appModel
  , appMessage
  , navigationSchema
  , waitBeforeNavigation
  , resetContentScroll
  , bootTheme
  , applyTheme
  , app
  ) where

import Prelude

import Data.Function.Uncurried (runFn2)
import Data.Maybe (Maybe(..))
import Data.Nullable (notNull, null, toMaybe)
import Data.Unit (Unit)
import Effect.Class (liftEffect)
import EffectTS (Eff, sleep)
import EffectTS.Literal (literal, literalLabel)
import EffectTS.Option as Option
import EffectTS.Schema (Schema, boolean, int, literals, struct, taggedUnion)
import EffectTS.TaggedUnion (TaggedUnion, case_, on, tagged)
import Site.Browser (attemptOr)
import Site.Component (run, stay)
import Site.Dom (afterPaint)
import Site.Ffi.Browser (matchesMedia, scrollToTop, setStorageItem, storageItem, toggleRootClass)
import Site.Ffi.Component (CommandDef, Component, Current, Next, command, component, issue, issuePlain, keyedChild, child, plainCommand, silent)
import Site.Ffi.Config (contentScrollSelector, darkClassName, prefersDarkQuery, reducedMotionQuery, routeLeaveMilliseconds, themeStorageKey)
import Site.Ffi.Content (findPost, postsInSection)
import Site.Ffi.Html (Child, H)
import Site.Ffi.Route (Route, pushRoute, routeCase, routePath, routeSchema, routeSubscription)
import Site.Head (headEntries)
import Site.HomePage (homePage)
import Site.Html (node)
import Site.PostPage (postPage)
import Site.Route (isSameRoute, notFoundPathOf)
import Site.Theme (Theme, themeOf, themeSchema, toggleTheme)
import Site.View.Section (sectionView)
import Site.View.Shell (LabLink, Navigation, notFoundBody, standardBody)

type AppProps = { route :: Route }

type AppModel =
  { route :: Route
  , theme :: Theme
  , labLink :: LabLink
  , navigation :: Navigation
  , navigationRevision :: Int
  , navigated :: Boolean
  }

type AppMessage = TaggedUnion
  ( "ChangedRoute" :: { route :: Route }
  , "RequestedNavigation" :: { route :: Route }
  , "CompletedWaitBeforeNavigation" :: { route :: Route, revision :: Int }
  , "EnteredLabLink" :: {}
  , "LeftLabLink" :: {}
  , "ToggledTheme" :: {}
  , "CompletedBootTheme" :: { theme :: Theme }
  )

appProps :: Schema AppProps
appProps = struct { route: routeSchema }

navigationSchema :: Schema Navigation
navigationSchema = taggedUnion
  { "Settled": {}
  , "Leaving": { route: routeSchema, revision: int }
  }

labLinkSchema :: Schema LabLink
labLinkSchema = literals @( "Resting" :: Unit, "Engaged" :: Unit )

appModel :: Schema AppModel
appModel = struct
  { route: routeSchema
  , theme: themeSchema
  , labLink: labLinkSchema
  , navigation: navigationSchema
  , navigationRevision: int
  , navigated: boolean
  }

appMessage :: Schema AppMessage
appMessage = taggedUnion
  { "ChangedRoute": { route: routeSchema }
  , "RequestedNavigation": { route: routeSchema }
  , "CompletedWaitBeforeNavigation": { route: routeSchema, revision: int }
  , "EnteredLabLink": {}
  , "LeftLabLink": {}
  , "ToggledTheme": {}
  , "CompletedBootTheme": { theme: themeSchema }
  }

waitBeforeNavigation :: CommandDef { route :: Route, revision :: Int } AppMessage
waitBeforeNavigation =
  command "WaitBeforeNavigation" (struct { route: routeSchema, revision: int }) \{ route, revision } -> do
    reduced <- attemptOr false (matchesMedia reducedMotionQuery)
    unless reduced (sleep routeLeaveMilliseconds)
    pure (tagged @"CompletedWaitBeforeNavigation" { route, revision })

resetContentScroll :: CommandDef {} Unit
resetContentScroll =
  plainCommand "ResetContentScroll" (afterPaint *> liftEffect (scrollToTop contentScrollSelector))

bootTheme :: CommandDef {} AppMessage
bootTheme =
  plainCommand "BootTheme" do
    stored <- attemptOr null (storageItem themeStorageKey)
    theme <- case themeOf =<< toMaybe stored of
      Just theme -> pure theme
      Nothing -> do
        dark <- attemptOr false (matchesMedia prefersDarkQuery)
        pure (if dark then literal @"dark" else literal @"light")
    pure (tagged @"CompletedBootTheme" { theme })

applyTheme :: CommandDef { theme :: Theme } Unit
applyTheme =
  command "ApplyTheme" (struct { theme: themeSchema }) \{ theme } -> do
    liftEffect (runFn2 toggleRootClass darkClassName (theme == literal @"dark"))
    attemptOr unit (runFn2 setStorageItem themeStorageKey (literalLabel theme))

type Step = Next AppModel AppMessage {}

type Here = Current AppProps AppModel

settled :: Navigation
settled = tagged @"Settled" {}

resetScroll :: Step -> Step
resetScroll = run (silent (issuePlain resetContentScroll))

restore :: AppModel -> AppModel
restore model = model { navigation = settled, labLink = literal @"Resting" }

init :: AppProps -> Step
init props =
  stay
    { route: props.route
    , theme: literal @"light"
    , labLink: literal @"Resting"
    , navigation: settled
    , navigationRevision: 0
    , navigated: false
    }
    # run (issuePlain bootTheme)

update :: Here -> AppMessage -> Step
update { model } =
  case_
    # on @"ChangedRoute" (\{ route } -> changedRoute route)
    # on @"RequestedNavigation" (\{ route } -> requestedNavigation route)
    # on @"CompletedWaitBeforeNavigation" (\{ route, revision } -> completedWait route revision)
    # on @"EnteredLabLink" (\_ -> stay model { labLink = literal @"Engaged" })
    # on @"LeftLabLink" (\_ -> stay model { labLink = literal @"Resting" })
    # on @"ToggledTheme" (\_ -> toggledTheme)
    # on @"CompletedBootTheme" (\{ theme } -> stay model { theme = theme })
  where
  changedRoute route =
    let
      followed =
        ( case_
            # on @"Settled" (\_ -> false)
            # on @"Leaving" (\leaving -> isSameRoute leaving.route route)
        ) model.navigation
      routed =
        stay model
          { route = route
          , labLink = literal @"Resting"
          , navigation = settled
          , navigationRevision = model.navigationRevision + 1
          , navigated = true
          }
    in
      if followed then resetScroll routed else routed
  requestedNavigation route =
    let
      revision = model.navigationRevision + 1
    in
      if isSameRoute route model.route then
        stay model { navigation = settled, navigationRevision = revision }
          # run (pushRoute route)
          # resetScroll
      else
        stay model { navigation = tagged @"Leaving" { route, revision }, navigationRevision = revision }
          # run (issue waitBeforeNavigation { route, revision })
  completedWait route revision =
    ( case_
        # on @"Settled" (\_ -> stay model)
        # on @"Leaving" \leaving ->
            if leaving.revision == revision then stay model # run (pushRoute route) else stay model
    ) model.navigation
  toggledTheme =
    let
      theme = toggleTheme model.theme
    in
      stay model { theme = theme } # run (silent (issue applyTheme { theme }))

requested :: Route -> AppMessage
requested route = tagged @"RequestedNavigation" { route }

forwarded :: TaggedUnion ( "RequestedNavigation" :: { route :: Route } ) -> AppMessage
forwarded =
  case_
    # on @"RequestedNavigation" (\{ route } -> requested route)

view :: H AppMessage -> Here -> Child AppMessage
view h { model } =
  ( case_
      # on @"Home" (\_ -> body (child homePage h forwarded))
      # on @"Section" (\{ section } -> body (node (sectionView h requested section (postsInSection section))))
      # on @"Post" (\{ section, slug } -> post (Option.toMaybe (findPost section slug)))
      # on @"NotFound" (\_ -> notFound)
  ) (routeCase model.route)
  where
  shell =
    { route: model.route
    , theme: model.theme
    , labLink: model.labLink
    , navigation: model.navigation
    }
  messages =
    { navigate: requested
    , enteredLabLink: tagged @"EnteredLabLink" {}
    , leftLabLink: tagged @"LeftLabLink" {}
    , toggledTheme: tagged @"ToggledTheme" {}
    }
  body page = node (standardBody h messages shell page)
  notFound = node (notFoundBody h requested (notFoundPathOf model.route))
  post = case _ of
    Nothing -> notFound
    Just summary ->
      body
        ( keyedChild postPage h (routePath model.route)
            { summary, initialReveal: model.navigated }
            forwarded
        )

app :: Component AppProps AppModel AppMessage {}
app = component
  { name: "App"
  , props: notNull appProps
  , model: appModel
  , message: appMessage
  , events: null
  , restore: notNull restore
  , init
  , update
  , subscriptions: notNull \{ model } -> [ routeSubscription model.route \route -> tagged @"ChangedRoute" { route } ]
  , head: notNull \{ model } -> headEntries model.route
  , view
  }
