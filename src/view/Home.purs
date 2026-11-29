module Site.View.Home
  ( HomeMessages
  , randomScribble
  , homeView
  ) where

import Prelude

import Data.Array as Array
import Data.Number.Format as Number
import Data.Void (Void)
import EffectTS.TaggedUnion as Tagged
import Site.Ffi.Config (emailAddress, githubAvatarUrl, githubDisplayName, githubLocation, githubProfileUrl, githubUsername)
import Site.Dom (attachedStream)
import Site.GitHub (Activity, Status)
import EffectUI.Html (attr, attrs, children, class_, element, issueSilent, key, mountStream, node, on, onMount, text, (:=))
import EffectUI.Html (Builder, H, MountDef)
import Site.Ffi.Post (Summary)
import Site.Ffi.Route (Route, postRoute)
import Site.ScribbleWidget (attachScribble, scribbleKey, scribblePathKey)
import Site.View.Icons (githubIcon, mailIcon)
import Site.View.Link (internalLink)

type HomeMessages m =
  { navigate :: Route -> m
  , engagedGitHubPreview :: m
  }

randomScribble :: MountDef Void
randomScribble = mountStream "RandomScribble" (attachedStream attachScribble)

span :: forall m. H m -> String -> Builder m
span h className = element "span" h # class_ className

thinkingAbout :: forall m. H m -> Builder m
thinkingAbout h =
  element "span" h
    # attr ("data-" <> scribbleKey) "true"
    # class_ "thinking-scribble"
    # onMount (issueSilent randomScribble)
    # children
        [ node (span h "thinking-scribble-text" # children [ text "thinking about" ])
        , node
            ( element "svg" h
                # attrs [ "aria-hidden" := "true", "viewBox" := "0 0 132 72", "class" := "thinking-scribble-svg" ]
                # children
                    [ node
                        ( element "path" h
                            # attrs
                                [ ("data-" <> scribblePathKey) := "true"
                                , "d" := "M8 38Q12 8 43 12 76 16 57 45 38 70 20 48 0 24 47 6 92-4 111 25 128 52 83 51 35 49 61 13 84-12 105 36 118 72 68 61 17 50 31 17 41-8 79 17 112 38 75 66 35 82 14 43-2 13 49 20 103 27 88 55 73 78 42 47 12 17 55 5 98-5 119 31 129 60 82 42 37 24 47 59 55 79 91 53 122 32 97 14 71-4 28 31 5 54 52 67 100 76 109 38 116 6 66 25 22 43 41 8 62-10 89 30 108 58 65 55 26 52 21 31 17 9 60 16 104 22 93 48 80 70 48 40 22 15 71 7 116 1 119 39 120 68 72 48 29 31 8 38"
                                , "stroke" := "currentColor"
                                , "stroke-width" := "5.5"
                                , "stroke-linecap" := "round"
                                , "stroke-linejoin" := "round"
                                , "class" := "thinking-scribble-path"
                                ]
                        )
                    ]
            )
        ]

strongClass :: String
strongClass = "font-semibold text-neutral-600 dark:text-neutral-300"

ready :: forall m. H m -> Activity -> Builder m
ready h activity =
  element "span" h
    # children
        [ node
            ( span h "github-contribution-grid mt-3 grid w-full grid-flow-col grid-rows-4 gap-[2px]"
                # children
                    ( activity.levels <#> \level ->
                        node
                          ( element "i" h
                              # attr "data-level" (Number.toString level)
                              # class_ "github-contribution block aspect-square w-full rounded-[1px]"
                          )
                    )
            )
        , node
            ( span h "mt-2 flex items-center gap-1.5 text-[10px] text-neutral-400"
                # children
                    [ node
                        ( element "span" h
                            # children
                                [ node (element "strong" h # class_ strongClass # children [ text (Number.toString activity.contributions) ])
                                , text " contributions"
                                ]
                        )
                    , node (element "span" h # attr "aria-hidden" "true" # children [ text "·" ])
                    , node
                        ( element "span" h
                            # children
                                [ node (element "strong" h # class_ strongClass # children [ text (Number.toString activity.followers) ])
                                , text " followers"
                                ]
                        )
                    ]
            )
        ]

activityView :: forall m. H m -> Status -> Builder m
activityView h =
  Tagged.case_
    # Tagged.on @"Loading" (\_ -> span h "mt-3 block h-14 w-full animate-pulse rounded-sm bg-neutral-100 dark:bg-neutral-800")
    # Tagged.on @"Failed" (\_ -> span h "mt-3 block text-[10px] text-neutral-400" # children [ text "GitHub activity is unavailable." ])
    # Tagged.on @"Ready" (\{ activity } -> ready h activity)

gitHubCard :: forall m. H m -> HomeMessages m -> Status -> Builder m
gitHubCard h messages status =
  span h "github-preview group/github relative inline-block"
    # on "mouseenter" messages.engagedGitHubPreview
    # children
        [ node
            ( element "a" h
                # attrs [ "href" := githubProfileUrl, "target" := "_blank", "rel" := "noreferrer" ]
                # on "focus" messages.engagedGitHubPreview
                # class_ "underline decoration-dotted decoration-neutral-400 underline-offset-4 hover:text-coral"
                # children [ node (githubIcon h), node (span h "ml-1" # children [ text "GitHub" ]) ]
            )
        , node
            ( span h "github-preview-card pointer-events-none absolute bottom-[calc(100%+0.6rem)] left-1/2 z-30 w-52 rounded-md border border-neutral-200 bg-white p-3 text-left opacity-0 shadow-lg transition duration-200 group-hover/github:pointer-events-auto group-hover/github:opacity-100 group-focus-within/github:pointer-events-auto group-focus-within/github:opacity-100 dark:border-neutral-700 dark:bg-neutral-900"
                # children
                    [ node
                        ( span h "flex items-center gap-2.5"
                            # children
                                [ node (element "img" h # attrs [ "src" := githubAvatarUrl, "alt" := "" ] # class_ "h-8 w-8 rounded-full")
                                , node
                                    ( span h "flex min-w-0 flex-col leading-tight"
                                        # children
                                            [ node (element "strong" h # class_ "text-[12px] text-ink dark:text-neutral-100" # children [ text githubDisplayName ])
                                            , node (span h "text-[10px] text-neutral-400" # children [ text ("@" <> githubUsername <> " · " <> githubLocation) ])
                                            ]
                                    )
                                ]
                        )
                    , node (activityView h status)
                    ]
            )
        ]

introduction :: forall m. H m -> HomeMessages m -> Status -> Builder m
introduction h messages status =
  element "section" h
    # class_ "reveal-step reveal-step-2 w-full"
    # children
        [ node
            ( element "div" h
                # class_ "space-y-3 text-[13px] leading-[1.7] text-ink dark:text-neutral-200"
                # children
                    [ node (element "p" h # children [ text "Frontend engineer from Indonesia. I build interfaces and developer tools, with equal interest in how software feels and how it works." ])
                    , node
                        ( element "p" h
                            # children
                                [ text "This is where I share what I’m building, learning, and "
                                , node (thinkingAbout h)
                                , text " through projects, experiments, and notes on software."
                                ]
                        )
                    , node
                        ( element "p" h
                            # children
                                [ text "Find me on "
                                , node (gitHubCard h messages status)
                                , node (span h "mx-1 text-coral" # children [ text "↗" ])
                                , text " or email "
                                , node
                                    ( element "a" h
                                        # attr "href" ("mailto:" <> emailAddress)
                                        # class_ "inline-flex items-center gap-1 underline decoration-dotted decoration-neutral-400 underline-offset-4 hover:text-coral"
                                        # children [ node (mailIcon h), text emailAddress ]
                                    )
                                , text "."
                                ]
                        )
                    ]
            )
        ]

postRow :: forall m. H m -> HomeMessages m -> Summary -> Builder m
postRow h messages post =
  internalLink h messages.navigate (postRoute post.section post.slug)
    # key post.slug
    # class_ "post-row group flex w-full items-center gap-3 py-2 text-[12px] leading-[1.7] no-underline"
    # children
        [ node (span h "min-w-0 font-instrument text-[16px] leading-[1.3] text-ink transition-colors group-hover:text-coral dark:text-neutral-200 dark:group-hover:text-coral-bright" # children [ text post.title ])
        , node (span h "min-h-px min-w-6 flex-1 border-b border-neutral-300 dark:border-neutral-600")
        , node (span h "shrink-0 whitespace-nowrap text-right text-neutral-600 dark:text-neutral-400 max-sm:hidden" # children [ text post.dateLabel ])
        ]

latestPosts :: forall m. H m -> HomeMessages m -> Array Summary -> Builder m
latestPosts h messages posts =
  element "section" h
    # class_ "reveal-step reveal-step-3 space-y-6"
    # children
        [ node (element "p" h # class_ "text-[12px] text-neutral-500" # children [ text "Latest posts" ])
        , node
            if Array.null posts then element "p" h # class_ "text-[12px] text-neutral-500" # children [ text "No posts yet." ]
            else element "div" h # class_ "flex w-full flex-col" # children (map (node <<< postRow h messages) posts)
        ]

homeView :: forall m. H m -> HomeMessages m -> Array Summary -> Status -> Builder m
homeView h messages posts status =
  element "div" h
    # class_ "space-y-12"
    # children [ node (introduction h messages status), node (latestPosts h messages posts) ]
