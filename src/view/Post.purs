module Site.View.Post
  ( PostMessages
  , PostModel
  , Article
  , Neighbors
  , ditherImages
  , trackReadingProgress
  , postView
  ) where

import Prelude

import Data.Array as Array
import Data.Function.Uncurried (runFn2)
import Data.Maybe (Maybe(..), isJust)
import Data.String.CodeUnits as CodeUnits
import Data.String.Common (toLower)
import Data.String.Pattern (Pattern(..))
import Data.Unit (Unit)
import Data.Void (Void)
import EffectTS.Literal (Literal, literal)
import EffectTS.Option (Option, toMaybe)
import EffectTS.TaggedUnion (TaggedUnion)
import Site.Ffi.BodyNode (BodyNode)
import Site.DitherArticle (attachDitheredImages)
import Site.Dom (attachedStream)
import Site.Html (attr, attrs, children, class_, element, empty, issue, issueSilent, key, mapMount, mountStream, node, onMount, text, (:=))
import Site.Ffi.Html (Builder, Child, H, MountDef)
import Site.Post (PostReveal, visibleSlices)
import Site.Ffi.Post (Section, Summary)
import Site.Reading (ProgressCommand, ReadingProgress)
import Site.ReadingBrowser (readingProgressStream)
import Site.Ffi.Route (Route, postRoute)
import Site.View.Link (internalLink)
import Site.View.PostBody (postSlice)
import Site.View.Reading (actionBar, readingRail)

type PostMessages m =
  { navigate :: Route -> m
  , clickedTick :: Int -> m
  , pressedKey :: ProgressCommand -> m
  , clickedCopyLink :: m
  , updatedProgress :: ReadingProgress -> m
  }

type PostModel =
  { load :: Literal ( "Loading" :: Unit, "Loaded" :: Unit, "Failed" :: Unit )
  , reveal :: PostReveal
  , reading :: ReadingProgress
  , copy :: { status :: TaggedUnion ( "NotCopied" :: {}, "Copied" :: {} ), revision :: Int }
  }

type Article =
  { slug :: String
  , title :: String
  , section :: Section
  , dateLabel :: String
  , banner :: Option String
  , toc :: Array { id :: String, label :: String, level :: Int }
  , slices :: Array (Array BodyNode)
  }

type Neighbors = { older :: Option Summary, newer :: Option Summary }

ditherImages :: MountDef Void
ditherImages = mountStream "DitherImages" (attachedStream attachDitheredImages)

trackReadingProgress :: MountDef ReadingProgress
trackReadingProgress = mountStream "TrackReadingProgress" readingProgressStream

mediaPath :: String -> String
mediaPath source = toLower (CodeUnits.takeWhile (\c -> c /= '?' && c /= '#') source)

endsWith :: String -> String -> Boolean
endsWith suffix value = isJust (CodeUnits.stripSuffix (Pattern suffix) value)

coverClass :: String
coverClass = "reveal-step reveal-step-2 post-cover overflow-hidden rounded-lg"

cover :: forall m r. H m -> { title :: String | r } -> String -> Builder m
cover h post banner
  | endsWith ".mp4" (mediaPath banner) =
      element "div" h
        # class_ coverClass
        # children
            [ node
                ( element "video" h
                    # attrs
                        [ "src" := banner
                        , "autoplay" := "true"
                        , "muted" := "true"
                        , "loop" := "true"
                        , "playsinline" := "true"
                        , "preload" := "metadata"
                        , "aria-label" := post.title
                        ]
                    # class_ "post-cover-media"
                )
            ]
  | endsWith ".gif" (mediaPath banner) =
      element "div" h
        # class_ coverClass
        # children
            [ node
                ( element "img" h
                    # attrs [ "src" := banner, "alt" := post.title, "loading" := "eager", "fetchpriority" := "high" ]
                    # class_ "post-cover-media"
                )
            ]
  | otherwise =
      element "div" h
        # attr "data-dithered-image" ""
        # class_ "reveal-step reveal-step-2 dithered-image relative overflow-hidden post-cover rounded-lg"
        # children
            [ node
                ( element "img" h
                    # attrs [ "src" := banner, "alt" := post.title, "data-dithered-source" := "", "loading" := "eager", "fetchpriority" := "high" ]
                    # class_ "dithered-image-source absolute inset-0 h-full w-full object-cover"
                )
            , node
                ( element "canvas" h
                    # attrs [ "aria-hidden" := "true", "data-dithered-canvas" := "" ]
                    # class_ "cover-canvas block"
                )
            ]

maybeCover :: forall m r. H m -> { title :: String, banner :: Option String | r } -> Child m
maybeCover h post = case toMaybe post.banner of
  Nothing -> empty
  Just banner -> node (cover h post banner)

titleRow :: forall m r. H m -> { title :: String, dateLabel :: String | r } -> Builder m
titleRow h post =
  element "div" h
    # class_ "reveal-step reveal-step-3 flex w-full min-w-0 items-center gap-3 text-[12px] leading-[1.7]"
    # children
        [ node
            ( element "h1" h
                # class_ "min-w-0 font-instrument text-2xl leading-tight text-balance text-ink dark:text-neutral-100"
                # children [ text post.title ]
            )
        , node (element "span" h # class_ "min-h-px min-w-6 flex-1 border-b border-neutral-300 dark:border-neutral-600")
        , node
            ( element "span" h
                # class_ "shrink-0 text-right text-neutral-600 dark:text-neutral-400"
                # children [ text post.dateLabel ]
            )
        ]

neighborLink :: forall m. H m -> PostMessages m -> Summary -> Boolean -> Builder m
neighborLink h messages neighbor isNewer =
  internalLink h messages.navigate (postRoute neighbor.section neighbor.slug)
    # class_ ("group flex flex-col gap-1 rounded-md border border-hairline px-4 py-3 no-underline transition-colors hover:border-coral dark:border-neutral-800 " <> if isNewer then "items-end text-right" else "items-start text-left")
    # children
        [ node
            ( element "span" h
                # class_ "text-[10px] uppercase tracking-[0.07em] text-neutral-600 dark:text-neutral-400"
                # children [ text (if isNewer then "Newer" else "Older") ]
            )
        , node
            ( element "span" h
                # class_ "font-instrument text-[15px] leading-snug text-ink group-hover:text-coral dark:text-neutral-200 dark:group-hover:text-coral-bright"
                # children [ text neighbor.title ]
            )
        ]

neighborSlot :: forall m. H m -> PostMessages m -> Option Summary -> Boolean -> Child m
neighborSlot h messages neighbor isNewer = case toMaybe neighbor of
  Nothing -> node (element "span" h)
  Just summary -> node (neighborLink h messages summary isNewer)

postNavigation :: forall m. H m -> PostMessages m -> Neighbors -> Child m
postNavigation h messages neighbors = case toMaybe neighbors.older, toMaybe neighbors.newer of
  Nothing, Nothing -> empty
  _, _ ->
    node
      ( element "nav" h
          # attr "aria-label" "Post navigation"
          # class_ "reveal-step reveal-step-4 mt-12 grid grid-cols-2 gap-3 border-t border-hairline pt-6 dark:border-neutral-800"
          # children
              [ neighborSlot h messages neighbors.older false
              , neighborSlot h messages neighbors.newer true
              ]
      )

layoutClass :: String
layoutClass = "post-layout relative w-full"

article :: forall m. H m -> PostMessages m -> PostModel -> Neighbors -> Article -> Builder m
article h messages model neighbors post =
  let
    hasRail = not (Array.null post.toc)
    layout = element "div" h # attr "data-post-layout" "true" # class_ layoutClass
    tracked =
      if hasRail then layout # onMount (mapMount messages.updatedProgress (issue trackReadingProgress))
      else layout
  in
    tracked
      # children
          [ if hasRail then node (readingRail h { clickedTick: messages.clickedTick, pressedKey: messages.pressedKey } model.reading) else empty
          , node
              ( element "article" h
                  # class_ "min-w-0 space-y-6"
                  # onMount (issueSilent ditherImages)
                  # children
                      [ maybeCover h post
                      , node (titleRow h post)
                      , node
                          ( element "div" h
                              # class_ "reveal-prose post-prose prose prose-neutral dark:prose-invert max-w-none prose-headings:font-instrument"
                              # attr "data-post-body" post.slug
                              # children (Array.mapWithIndex (slice h) (runFn2 visibleSlices model.reveal post.slices))
                          )
                      , node (actionBar h { navigate: messages.navigate, clickedCopyLink: messages.clickedCopyLink } post.section model.copy.status)
                      , postNavigation h messages neighbors
                      ]
              )
          ]

slice :: forall m. H m -> Int -> Array BodyNode -> Child m
slice h index nodes =
  node
    ( element "div" h
        # key (show index)
        # class_ "post-slice"
        # attr "data-post-slice" (show index)
        # children (postSlice h nodes)
    )

bodyPlaceholderWidths :: Array String
bodyPlaceholderWidths = [ "w-full", "w-11/12", "w-4/5", "w-full", "w-10/12", "w-2/3" ]

pendingArticle :: forall m. H m -> Summary -> Builder m
pendingArticle h summary =
  element "div" h
    # attrs [ "data-post-layout" := "true", "aria-busy" := "true" ]
    # class_ layoutClass
    # children
        [ node
            ( element "article" h
                # class_ "min-w-0 space-y-6"
                # children
                    [ maybeCover h summary
                    , node (titleRow h summary)
                    , node
                        ( element "div" h
                            # class_ "space-y-3 pt-2"
                            # children
                                ( [ node (element "span" h # class_ "sr-only" # children [ text "Loading post…" ]) ]
                                    <> map placeholder bodyPlaceholderWidths
                                )
                        )
                    ]
            )
        ]
  where
  placeholder width =
    node
      ( element "div" h
          # class_ ("h-3 rounded bg-neutral-200 motion-safe:animate-pulse dark:bg-neutral-800 " <> width)
          # attr "aria-hidden" "true"
      )

postView :: forall m. H m -> PostMessages m -> PostModel -> Summary -> Neighbors -> Option Article -> Builder m
postView h messages model summary neighbors loaded = case toMaybe loaded of
  Just post -> article h messages model neighbors post
  Nothing
    | model.load == literal @"Failed" ->
        element "p" h
          # class_ "text-neutral-600"
          # children [ text "This post could not be loaded." ]
    | otherwise -> pendingArticle h summary
