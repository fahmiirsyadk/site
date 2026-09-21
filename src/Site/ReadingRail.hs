{-# LANGUAGE LambdaCase #-}
{-# LANGUAGE OverloadedStrings #-}

-- | The rail owns its rapidly changing state. Scrolling never rebuilds the
-- article or shell. Its named subscription is cancelled on component removal.
module Site.ReadingRail (component, Action (..), update) where

import Miso (Component (mailbox, mount), Effect, View, fragment, io_, mailParent, mountWithProps_, startSub, text)
import qualified Miso as Miso
import Miso.State (get, put)
import qualified Miso.CSS as CSS
import Miso.Event (Decoder, at, on)
import Miso.Html.Element as H
import Miso.Html.Event as E
import Miso.Html.Property as P
import Miso.JSON (Result (..), Value, fromJSON, withObject, (.:))
import Miso.Property (textProp)
import Miso.String (MisoString, ms)
import Site.Scroll
import qualified Site.Widgets.Scroll as Scroll

data Action
  = Mounted
  | Measured ReadingProgress
  | SelectedReadingProgress Int
  | AdjustedReadingProgress Int
  | IgnoredKey
  deriving (Show, Eq)

component :: Eq context => MisoString -> Component context () ReadingProgress Action
component identifier = (Miso.component emptyReadingProgress (update identifier)
  (\_ _ -> readingRail identifier))
  { mount = Just Mounted
  , mailbox = readingRailMailbox
  }

readingRailMailbox :: Value -> Maybe Action
readingRailMailbox value = case (fromJSON value :: Result Int) of
  Success percent -> Just (SelectedReadingProgress percent)
  Error _         -> Nothing

update :: MisoString -> Action -> Effect context props ReadingProgress Action
update identifier = \case
  Mounted -> startSub ("reading-progress" :: MisoString) $ \sink _ ->
    Scroll.watchReadingProgress identifier (sink . Measured)
  Measured progress -> put progress
  SelectedReadingProgress percent -> io_ (Scroll.scrollToProgress (clampProgress percent))
  AdjustedReadingProgress delta -> do
    progress <- get
    io_ (Scroll.scrollToProgress (clampProgress (readingPercent progress + delta)))
  IgnoredKey -> pure ()

readingRail :: Eq context => MisoString -> ReadingProgress -> View context ReadingProgress Action
readingRail identifier progress =
  H.aside_
    [ P.id_ identifier
    , P.class_ "absolute inset-y-0 right-[calc((100%-100vw)/2+0.25rem)] z-20 w-2.5 lg:right-[calc((100%-100vw)/2+2rem)] lg:w-4" ]
    [ H.div_
        [ P.class_ "sticky top-32 h-[calc(100vh-16rem)] w-2.5 lg:w-4" ]
        ( [ mountWithProps_ (identifier <> "-ticks") (readingHeadings progress) tickComponent
          ] <> [ progressSlider progress, progressHandle progress ] )
    ]

data TickAction = TickSelected Int
  deriving (Show, Eq)

tickComponent :: Component context [HeadingPosition] () TickAction
tickComponent = Miso.component () tickUpdate tickView

tickUpdate :: TickAction -> Effect context [HeadingPosition] () TickAction
tickUpdate (TickSelected percent) = mailParent percent

tickView :: context -> [HeadingPosition] -> () -> View context () TickAction
tickView _ headings _ = fragment (map tick [0 .. 99] <> [bottomTick])
  where
    tick value =
      H.span_
        [ P.aria_ "hidden" "true"
        , P.data_ "reading-progress-tick" (ms value)
        , P.class_ "group absolute right-0 z-30 h-[1%] w-16 cursor-pointer lg:w-20"
        , CSS.style_ [("top", ms value <> "%")]
        , E.onClick (TickSelected value)
        ]
        [ H.span_ [ P.class_ (tickMarkerClass headings value <> " top-0") ] [] ]
    bottomTick =
      H.span_
        [ P.aria_ "hidden" "true"
        , P.data_ "reading-progress-tick" "100"
        , P.class_ "group absolute right-0 z-30 h-[1%] w-16 cursor-pointer lg:w-20"
        , CSS.style_ [("bottom", "0px")]
        , E.onClick (TickSelected 100)
        ]
        [ H.span_ [ P.class_ (tickMarkerClass headings 100 <> " bottom-0") ] [] ]
-----------------------------------------------------------------------------
tickMarkerClass :: [HeadingPosition] -> Int -> MisoString
tickMarkerClass headings value = case filter ((== value) . posProgress) headings of
  [] -> baseTickClass
  (heading : _) -> headingTickClass (posLevel heading)
-----------------------------------------------------------------------------
baseTickClass :: MisoString
baseTickClass =
  "absolute right-0 h-px w-3 origin-right scale-x-[0.375] bg-neutral-300 transition-[scale,background-color] duration-150 ease-out motion-reduce:transition-none group-hover:scale-x-100 group-hover:bg-neutral-600 dark:bg-gray-800 dark:group-hover:bg-gray-500 lg:w-5"
-----------------------------------------------------------------------------
headingTickClass :: Int -> MisoString
headingTickClass level =
  "absolute right-0 h-px w-3 origin-right transition-[scale,background-color] duration-150 ease-out motion-reduce:transition-none group-hover:scale-x-100 group-hover:bg-neutral-600 dark:group-hover:bg-gray-500 lg:w-5 "
    <> headingScale level
-----------------------------------------------------------------------------
headingScale :: Int -> MisoString
headingScale = \case
  2 -> "scale-x-100 bg-neutral-500 dark:bg-gray-600"
  3 -> "scale-x-[0.875] bg-neutral-500/85 dark:bg-gray-600/85"
  4 -> "scale-x-75 bg-neutral-500/70 dark:bg-gray-600/70"
  _ -> "scale-x-[0.625] bg-neutral-500/55 dark:bg-gray-600/55"
-----------------------------------------------------------------------------
progressSlider :: ReadingProgress -> View context ReadingProgress Action
progressSlider progress =
  H.div_
    [ textProp "aria-label" "Reading progress"
    , textProp "aria-orientation" "vertical"
    , textProp "aria-valuemax" "100"
    , textProp "aria-valuemin" "0"
    , textProp "aria-valuenow" (ms (readingPercent progress))
    , textProp "aria-valuetext" (ms (readingPercent progress) <> "% read")
    , P.class_ "peer absolute inset-y-0 -right-2 z-20 w-16 cursor-pointer touch-manipulation outline-none"
    , P.role_ "slider"
    , P.tabindex_ "0"
    , on "keydown" keyDecoder (\key _ _ -> progressAction key)
    ]
    []
-----------------------------------------------------------------------------
keyDecoder :: Decoder MisoString
keyDecoder = at [] $ withObject "keydown" $ \object -> object .: "key"
-----------------------------------------------------------------------------
progressAction :: MisoString -> Action
progressAction key = case progressCommand key of
  Just (AdjustBy delta)    -> AdjustedReadingProgress delta
  Just (SelectAt position) -> SelectedReadingProgress position
  Nothing                  -> IgnoredKey
-----------------------------------------------------------------------------
progressHandle :: ReadingProgress -> View context ReadingProgress Action
progressHandle progress =
  H.span_
    [ P.aria_ "hidden" "true"
    , P.class_ "pointer-events-none absolute right-0 z-40 h-px w-3 peer-focus-visible:outline-1 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-orange-500 peer-focus-visible:outline-dashed lg:w-5"
    , CSS.style_ [("top", ms (readingPercent progress) <> "%")]
    ]
    [ H.span_
        [ P.class_ "absolute top-1/2 right-6 hidden -translate-y-1/2 lg:block" ]
        [ H.span_
            [ P.class_ "font-mono text-xs leading-none text-orange-500 tabular-nums" ]
            [ text (ms (readingPercent progress) <> "%") ]
        ]
    , H.span_
        [ P.class_ "absolute inset-0 origin-right bg-orange-500" ]
        []
    ]
-----------------------------------------------------------------------------
