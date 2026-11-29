module Site.View.Shell
  ( LabLink
  , Navigation
  , ShellModel
  , ShellMessages
  , drawSeaFooter
  , drawHollowMark
  , standardBody
  , notFoundBody
  ) where

import Prelude

import Data.Maybe (Maybe(..))
import Data.Unit (Unit)
import Data.Void (Void)
import EffectTS.Literal (Literal, literal)
import EffectTS.TaggedUnion (TaggedUnion)
import EffectTS.TaggedUnion as Tagged
import Site.Ffi.Config (brandMark, contentScrollId, hollowMarkClass, labInteractionHovered, labInteractionIdle, labInteractionKey, pageViewId, routeMotionIdle, routeMotionKey, routeMotionLeaving, seaCanvasId, seaFooterId)
import Site.Dom (attachedStream)
import Site.HollowMark (attachHollowMark, hollowStateAttribute)
import EffectUI.Html (attr, attrs, children, class_, element, id, issueSilent, mountStream, node, on, onMount, text, (:=))
import EffectUI.Html (Builder, Child, H, MountDef)
import Site.Ffi.Post (Section)
import Site.Route (activeSection)
import Site.Ffi.Route (Route, homeRoute, sectionRoute)
import Site.SeaFooter (attachSeaFooter, seaStateAttribute)
import Site.Theme (Theme, toggleLabel)
import Site.View.Icons (moonIcon, sunIcon)
import Site.View.Link (internalLink)

type LabLink = Literal ( "Resting" :: Unit, "Engaged" :: Unit )

type Navigation = TaggedUnion
  ( "Settled" :: {}
  , "Leaving" :: { route :: Route, revision :: Int }
  )

type ShellModel =
  { route :: Route
  , theme :: Theme
  , labLink :: LabLink
  , navigation :: Navigation
  }

type ShellMessages m =
  { navigate :: Route -> m
  , enteredLabLink :: m
  , leftLabLink :: m
  , toggledTheme :: m
  }

drawSeaFooter :: MountDef Void
drawSeaFooter = mountStream "DrawSeaFooter" (attachedStream attachSeaFooter)

drawHollowMark :: MountDef Void
drawHollowMark = mountStream "DrawHollowMark" (attachedStream attachHollowMark)

isActive :: Section -> Maybe Section -> Boolean
isActive section active = active == Just section

linkClass :: Boolean -> String
linkClass current =
  if current then "text-coral transition-colors dark:text-coral-bright"
  else "text-neutral-500 transition-colors hover:text-coral dark:text-neutral-400 dark:hover:text-coral-bright"

ariaCurrent :: Boolean -> String
ariaCurrent current = if current then "page" else "false"

navigationLink :: forall m. H m -> ShellMessages m -> Section -> String -> Maybe Section -> Builder m
navigationLink h messages section label active =
  let
    current = isActive section active
  in
    internalLink h messages.navigate (sectionRoute section)
      # attr "aria-current" (ariaCurrent current)
      # class_ (linkClass current)
      # children [ text label ]

labLink :: forall m. H m -> ShellMessages m -> Maybe Section -> Builder m
labLink h messages active =
  let
    current = isActive (literal @"lab") active
  in
    internalLink h messages.navigate (sectionRoute (literal @"lab"))
      # attrs [ "aria-current" := ariaCurrent current, "data-lab-link" := "true" ]
      # on "mouseenter" messages.enteredLabLink
      # on "mouseleave" messages.leftLabLink
      # on "focus" messages.enteredLabLink
      # on "blur" messages.leftLabLink
      # class_ (linkClass current)
      # children [ text "lab" ]

themeToggle :: forall m. H m -> ShellMessages m -> Theme -> Builder m
themeToggle h messages theme =
  let
    label = toggleLabel theme
  in
    element "button" h
      # attrs [ "type" := "button", "title" := label, "aria-label" := label ]
      # on "click" messages.toggledTheme
      # class_ "footer-theme-toggle"
      # children
          [ node (element "span" h # class_ "theme-sun" # children [ node (sunIcon h) ])
          , node (element "span" h # class_ "theme-moon" # children [ node (moonIcon h) ])
          ]

labInteractionOf :: ShellModel -> String
labInteractionOf model =
  if model.labLink == literal @"Engaged" || isActive (literal @"lab") (activeSection model.route) then labInteractionHovered
  else labInteractionIdle

hollowMark :: forall m. H m -> ShellModel -> Builder m
hollowMark h model =
  element "canvas" h
    # attrs
        [ ("data-" <> labInteractionKey) := labInteractionOf model
        , hollowStateAttribute := "starting"
        , "role" := "img"
        , "aria-label" := "Faah hollow mark"
        ]
    # class_ hollowMarkClass
    # onMount (issueSilent drawHollowMark)

routeMotionOf :: ShellModel -> String
routeMotionOf model =
  ( Tagged.case_
      # Tagged.on @"Settled" (\_ -> routeMotionIdle)
      # Tagged.on @"Leaving" (\_ -> routeMotionLeaving)
  ) model.navigation

siteHeader :: forall m. H m -> ShellMessages m -> ShellModel -> Builder m
siteHeader h messages model =
  let
    active = activeSection model.route
  in
    element "header" h
      # class_ "reveal-step reveal-step-1 [&_a:focus-visible]:text-coral-deep [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-4 [&_a:focus-visible]:outline-coral-deep dark:[&_a:focus-visible]:text-coral-bright dark:[&_a:focus-visible]:outline-coral-bright"
      # children
          [ node (element "div" h # class_ "w-16" # children [ node (hollowMark h model) ])
          , node
              ( element "div" h
                  # class_ "mt-10 flex flex-wrap items-baseline gap-x-5 gap-y-2"
                  # children
                      [ node
                          ( internalLink h messages.navigate homeRoute
                              # class_ "font-instrument text-[18px] font-semibold tracking-tight text-ink no-underline transition-colors hover:text-coral dark:text-neutral-100 dark:hover:text-coral-bright"
                              # children [ text brandMark ]
                          )
                      , node
                          ( element "nav" h
                              # attr "aria-label" "Primary navigation"
                              # class_ "flex items-center gap-4 text-xs leading-none"
                              # children
                                  [ node (navigationLink h messages (literal @"thought") "thought" active)
                                  , node (labLink h messages active)
                                  , node (themeToggle h messages model.theme)
                                  ]
                          )
                      ]
              )
          ]

siteFooter :: forall m. H m -> ShellModel -> Builder m
siteFooter h model =
  element "div" h
    # class_ "flex w-full min-h-0 flex-1 flex-col self-stretch mt-14"
    # children
        [ node
            ( element "div" h
                # attrs [ "id" := seaFooterId, ("data-" <> labInteractionKey) := labInteractionOf model ]
                # class_ "reveal-step reveal-step-4 relative mt-10 flex min-h-0 w-[calc(100%+4rem)] -mx-8 max-w-none flex-1 overflow-hidden rounded-lg bg-transparent dark:bg-ink"
                # children
                    [ node
                        ( element "canvas" h
                            # attrs [ "id" := seaCanvasId, seaStateAttribute := "starting" ]
                            # class_ "block w-full touch-none bg-transparent"
                            # onMount (issueSilent drawSeaFooter)
                        )
                    ]
            )
        ]

standardBody :: forall m. H m -> ShellMessages m -> ShellModel -> Child m -> Builder m
standardBody h messages model page =
  element "div" h
    # class_ "h-dvh max-h-dvh overflow-hidden bg-paper text-ink antialiased dark:bg-neutral-950 dark:text-neutral-100"
    # children
        [ node
            ( element "div" h
                # class_ "flex h-full w-full flex-col overflow-hidden md:flex-row"
                # children
                    [ node
                        ( element "main" h
                            # class_ "flex h-full min-h-0 min-w-0 flex-1 flex-col border-t border-hairline bg-white dark:border-neutral-800 dark:bg-neutral-900 md:border-t-0"
                            # children
                                [ node
                                    ( element "div" h
                                        # id contentScrollId
                                        # class_ "flex h-full min-h-0 w-full flex-1 flex-col items-center justify-start overflow-y-auto bg-white px-8 pb-0 pt-4 dark:bg-neutral-900 md:pt-14"
                                        # children
                                            [ node
                                                ( element "div" h
                                                    # class_ "w-full max-w-lg shrink-0 text-left"
                                                    # children
                                                        [ node (siteHeader h messages model)
                                                        , node
                                                            ( element "div" h
                                                                # id pageViewId
                                                                # attr ("data-" <> routeMotionKey) (routeMotionOf model)
                                                                # class_ "route-content mt-7"
                                                                # children [ page ]
                                                            )
                                                        ]
                                                )
                                            , node (siteFooter h model)
                                            ]
                                    )
                                ]
                        )
                    ]
            )
        ]

notFoundBody :: forall m. H m -> (Route -> m) -> String -> Builder m
notFoundBody h navigate path =
  element "div" h
    # class_ "flex min-h-screen w-full flex-col items-center justify-center bg-paper px-8 text-ink antialiased dark:bg-neutral-950 dark:text-neutral-100"
    # children
        [ node
            ( element "h1" h
                # class_ "reveal-step reveal-step-2 text-2xl font-semibold tracking-tight"
                # children [ text "Not found" ]
            )
        , node
            ( element "p" h
                # class_ "reveal-step reveal-step-2 mt-2 text-sm text-neutral-500 dark:text-neutral-400"
                # children [ text path ]
            )
        , node
            ( internalLink h navigate homeRoute
                # class_ "reveal-step reveal-step-2 mt-6 text-xs uppercase tracking-[0.2em] text-neutral-500 transition-colors hover:text-coral dark:text-neutral-400 dark:hover:text-coral-bright"
                # children [ text "Back to the start" ]
            )
        ]
