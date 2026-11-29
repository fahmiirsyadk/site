module Site.View.Reading
  ( ReadingMessages
  , ActionMessages
  , readingRail
  , actionBar
  ) where

import Prelude

import Data.Array as Array
import Data.Maybe (Maybe(..))
import EffectTS.Option (toMaybe)
import EffectTS.TaggedUnion (TaggedUnion)
import EffectTS.TaggedUnion as Tagged
import EffectUI.Html (attr, attrs, children, class_, element, node, on, onKey, style, text, (:=))
import EffectUI.Html (Builder, H)
import Site.Ffi.Post (Section)
import Site.Reading (HeadingPosition, ProgressCommand, ReadingProgress, progressCommandOf)
import Site.Ffi.Route (Route, sectionRoute)
import Site.View.Icons (chainLinkIcon, checkIcon, homeArrowIcon)
import Site.View.Link (internalLink)

type ReadingMessages m =
  { clickedTick :: Int -> m
  , pressedKey :: ProgressCommand -> m
  }

type ActionMessages m =
  { navigate :: Route -> m
  , clickedCopyLink :: m
  }

type CopyStatus = TaggedUnion ( "NotCopied" :: {}, "Copied" :: {} )

tickCount :: Int
tickCount = 100

baseTickClass :: String
baseTickClass = "absolute right-0 h-px w-3 origin-right scale-x-[0.375] bg-neutral-300 transition-[scale,background-color] duration-150 ease-out motion-reduce:transition-none group-hover:scale-x-100 group-hover:bg-neutral-600 dark:bg-gray-800 dark:group-hover:bg-gray-500 lg:w-5"

headingScale :: Int -> String
headingScale = case _ of
  2 -> "scale-x-100 bg-neutral-500 dark:bg-gray-600"
  3 -> "scale-x-[0.875] bg-neutral-500/85 dark:bg-gray-600/85"
  4 -> "scale-x-75 bg-neutral-500/70 dark:bg-gray-600/70"
  _ -> "scale-x-[0.625] bg-neutral-500/55 dark:bg-gray-600/55"

headingTickClass :: Int -> String
headingTickClass level = "absolute right-0 h-px w-3 origin-right transition-[scale,background-color] duration-150 ease-out motion-reduce:transition-none group-hover:scale-x-100 group-hover:bg-neutral-600 dark:group-hover:bg-gray-500 lg:w-5 " <> headingScale level

markerClass :: Array HeadingPosition -> Int -> String
markerClass headings value = case Array.find (\heading -> heading.progress == value) headings of
  Nothing -> baseTickClass
  Just heading -> headingTickClass heading.level

tickClass :: String
tickClass = "group absolute right-0 z-30 h-[1%] w-16 cursor-pointer lg:w-20"

tickAt :: forall m. H m -> ReadingMessages m -> Array HeadingPosition -> Int -> String -> Array { name :: String, value :: String } -> Builder m
tickAt h messages headings value edge position =
  element "span" h
    # attr "aria-hidden" "true"
    # attr "data-reading-progress-tick" (show value)
    # class_ tickClass
    # style position
    # on "click" (messages.clickedTick value)
    # children [ node (element "span" h # class_ (markerClass headings value <> " " <> edge)) ]

tick :: forall m. H m -> ReadingMessages m -> Array HeadingPosition -> Int -> Builder m
tick h messages headings value = tickAt h messages headings value "top-0" [ "top" := (show value <> "%") ]

bottomTick :: forall m. H m -> ReadingMessages m -> Array HeadingPosition -> Builder m
bottomTick h messages headings = tickAt h messages headings tickCount "bottom-0" [ "bottom" := "0px" ]

slider :: forall m. H m -> ReadingMessages m -> Int -> Builder m
slider h messages percent =
  element "div" h
    # attrs
        [ "aria-label" := "Reading progress"
        , "aria-orientation" := "vertical"
        , "aria-valuemax" := show tickCount
        , "aria-valuemin" := "0"
        , "aria-valuenow" := show percent
        , "aria-valuetext" := (show percent <> "% read")
        , "role" := "slider"
        , "tabindex" := "0"
        ]
    # class_ "peer absolute inset-y-0 -right-2 z-20 w-16 cursor-pointer touch-manipulation outline-none"
    # onKey "keydown" true (\{ key } -> messages.pressedKey <$> toMaybe (progressCommandOf key))

handle :: forall m. H m -> Int -> Builder m
handle h percent =
  element "span" h
    # attr "aria-hidden" "true"
    # class_ "pointer-events-none absolute right-0 z-40 h-px w-3 peer-focus-visible:outline-1 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-orange-500 peer-focus-visible:outline-dashed lg:w-5"
    # style [ "top" := (show percent <> "%") ]
    # children
        [ node
            ( element "span" h
                # class_ "absolute top-1/2 right-6 hidden -translate-y-1/2 lg:block"
                # children
                    [ node
                        ( element "span" h
                            # class_ "font-mono text-xs leading-none text-orange-500 tabular-nums"
                            # children [ text (show percent <> "%") ]
                        )
                    ]
            )
        , node (element "span" h # class_ "absolute inset-0 origin-right bg-orange-500")
        ]

readingRail :: forall m. H m -> ReadingMessages m -> ReadingProgress -> Builder m
readingRail h messages reading =
  element "aside" h
    # class_ "reveal-step reveal-step-4 absolute inset-y-0 right-[calc((100%-100vw)/2+0.25rem)] z-20 w-2.5 lg:right-[calc((100%-100vw)/2+2rem)] lg:w-4"
    # children
        [ node
            ( element "div" h
                # class_ "sticky top-32 h-[calc(100vh-16rem)] w-2.5 lg:w-4"
                # children
                    ( map (node <<< tick h messages reading.headings) (Array.range 0 (tickCount - 1))
                        <>
                          [ node (bottomTick h messages reading.headings)
                          , node (slider h messages reading.percent)
                          , node (handle h reading.percent)
                          ]
                    )
            )
        ]

copyLabel :: CopyStatus -> String
copyLabel =
  Tagged.case_
    # Tagged.on @"NotCopied" (\_ -> "Copy link to clipboard")
    # Tagged.on @"Copied" (\_ -> "Link copied")

copyTitle :: CopyStatus -> String
copyTitle =
  Tagged.case_
    # Tagged.on @"NotCopied" (\_ -> "Copy link")
    # Tagged.on @"Copied" (\_ -> "Copied")

copyIcon :: forall m. H m -> CopyStatus -> Builder m
copyIcon h =
  Tagged.case_
    # Tagged.on @"NotCopied" (\_ -> chainLinkIcon h)
    # Tagged.on @"Copied" (\_ -> checkIcon h)

actionBar :: forall m. H m -> ActionMessages m -> Section -> CopyStatus -> Builder m
actionBar h messages section status =
  element "div" h
    # class_ "reveal-step reveal-step-4 post-action-bar"
    # children
        [ node
            ( internalLink h messages.navigate (sectionRoute section)
                # attrs [ "aria-label" := "Back to section", "title" := "Back to section" ]
                # class_ "post-action-button"
                # children [ node (homeArrowIcon h) ]
            )
        , node
            ( element "button" h
                # attrs [ "type" := "button", "aria-label" := copyLabel status, "title" := copyTitle status ]
                # on "click" messages.clickedCopyLink
                # class_ "post-action-button"
                # children [ node (copyIcon h status) ]
            )
        ]
