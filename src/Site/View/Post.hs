-----------------------------------------------------------------------------
{-# LANGUAGE LambdaCase        #-}
{-# LANGUAGE OverloadedStrings #-}
-----------------------------------------------------------------------------
-- | One post: cover, title and date, the structured body, the reading rail,
-- the action bar, and the previous/next cards. Ported from the source's
-- @Page.Post@; the body itself is rendered by 'Site.Prose'.
module Site.View.Post
  ( postView
  ) where
-----------------------------------------------------------------------------
import           Data.Char (toLower)
import           Data.List (isSuffixOf)
import           Miso (text, (+>))
import           Miso.Html.Element as H
import           Miso.Html.Event as E
import           Miso.Html.Property as P
import           Miso.Property (key_, textProp)
import           Miso.String (MisoString, fromMisoString, ms)
-----------------------------------------------------------------------------
import           Site.Action (Action (..))
import qualified Site.Config as Config
import           Site.Content (Post)
import qualified Site.Content as Content
import           Site.Model (CopyStatus (..))
import qualified Site.Prose as Prose
import           Site.Route (Route (..))
import qualified Site.Route as Route
import qualified Site.ReadingRail as Rail
import           Site.View.Icons
  ( chainLinkIcon
  , checkIcon
  , homeArrowIcon
  )
import           Site.View.Link (Node, internalLink)
-----------------------------------------------------------------------------
postView :: Eq context => Post -> CopyStatus -> Int -> Node context
postView post status generation =
  H.div_
    [ P.data_ "post-layout" "true"
    , P.class_ "post-layout relative w-full"
    ]
    (rail <> [ article ])
  where
    rail
      | null (Content.postToc post) = []
      | otherwise = [ railKey +> Rail.component railKey ]
    railKey = "reading-rail-" <> ms generation <> "-" <> ms (Content.postSlug post)
    article =
      H.article_
        [ P.class_ "min-w-0 space-y-6" ]
        ( cover post
          <> [ titleRow post
             , H.div_
                 [ P.class_ (Config.postProseClass <> " prose prose-neutral dark:prose-invert max-w-none prose-headings:font-instrument") ]
                 (Prose.renderBlocks (Content.postBody post))
             , actionBar post status
             ]
          <> postNavigation post
        )
-----------------------------------------------------------------------------
titleRow :: Post -> Node context
titleRow post =
  H.div_
    [ P.class_ "flex w-full min-w-0 items-center gap-3 text-[12px] leading-[1.7]" ]
    [ H.h1_
        [ P.class_ "min-w-0 font-instrument text-2xl leading-tight text-balance text-ink dark:text-neutral-100" ]
         [ text (ms (Content.postTitle post)) ]
    , H.span_
        [ P.class_ "min-h-px min-w-6 flex-1 border-b border-neutral-300 dark:border-neutral-600" ]
        []
    , H.span_
        [ P.class_ "shrink-0 text-right text-neutral-600 dark:text-neutral-400" ]
         [ text (ms (Content.postDateLabel post)) ]
    ]
-----------------------------------------------------------------------------
cover :: Post -> [Node context]
cover post
  | Content.postBanner post == "" = []
  | isNativeMedia banner = [ nativeCover post banner ]
  | otherwise = [ ditheredCover post banner ]
  where
    banner = ms (Content.postBanner post)
-----------------------------------------------------------------------------
nativeCover :: Post -> MisoString -> Node context
nativeCover post banner =
  H.div_
    [ P.class_ "post-cover overflow-hidden rounded-lg" ]
    [ if isMp4 banner
        then H.video_
          [ P.src_ banner
          , textProp "autoplay" "true"
          , textProp "muted" "true"
          , textProp "loop" "true"
          , textProp "playsinline" "true"
          , P.preload_ "metadata"
           , textProp "aria-label" (ms (Content.postTitle post))
          , P.class_ "post-cover-media"
          ]
          []
        else H.img_
          [ P.src_ banner
           , textProp "alt" (ms (Content.postTitle post))
          , textProp "loading" "eager"
          , P.class_ "post-cover-media"
          ]
    ]
-----------------------------------------------------------------------------
-- | The dithered cover markup. The widget raises @data-dither-fallback@
-- itself when WebGL is missing, which is what keeps the source image
-- visible. Key the root by post and source so navigation replaces the canvas
-- and its texture instead of retaining the previous cover during upload.
ditheredCover :: Post -> MisoString -> Node context
ditheredCover post banner =
  H.div_
    [ key_ ("post-cover-" <> ms (Content.postSlug post) <> "-" <> banner)
    , P.class_ "dithered-image relative overflow-hidden post-cover rounded-lg"
    , P.data_ Config.ditheredImageKey ""
    ]
    [ H.img_
        [ P.src_ banner
         , textProp "alt" (ms (Content.postTitle post))
        , P.data_ Config.ditheredSourceKey ""
        , textProp "loading" "eager"
        , P.class_ "dithered-image-source absolute inset-0 h-full w-full object-cover"
        ]
    , H.canvas_
        [ P.aria_ "hidden" "true"
        , P.data_ Config.ditheredCanvasKey ""
        , P.class_ "cover-canvas block h-full w-full"
        ]
        []
    ]
-----------------------------------------------------------------------------
isNativeMedia :: MisoString -> Bool
isNativeMedia source = isMp4 source || isGif source
-----------------------------------------------------------------------------
-- | Only the path decides the media type, matching the content generator:
-- a query or fragment cannot turn an image URL into an MP4.
mediaPath :: MisoString -> String
mediaPath = map toLower . takeWhile (`notElem` ("?#" :: String)) . fromMisoString
-----------------------------------------------------------------------------
isMp4 :: MisoString -> Bool
isMp4 source = ".mp4" `isSuffixOf` mediaPath source
-----------------------------------------------------------------------------
isGif :: MisoString -> Bool
isGif source = ".gif" `isSuffixOf` mediaPath source
-----------------------------------------------------------------------------
actionBar :: Post -> CopyStatus -> Node context
actionBar post status =
  H.div_
    [ P.class_ "post-action-bar" ]
    [ internalLink (Section (Content.postSection post))
        [ textProp "aria-label" "Back to section"
        , P.title_ "Back to section"
        , P.class_ "post-action-button"
        ]
        [ homeArrowIcon ]
    , H.button_
        [ P.type_ "button"
        , E.onClick (ClickedCopyLink canonical)
        , textProp "aria-label" (copyAriaLabel status)
        , P.title_ (copyTitle status)
        , P.class_ "post-action-button"
        ]
        [ copyIcon status ]
    ]
  where
    canonical =
      Config.siteUrl <> Route.routePath (Post (Content.postSection post) (ms (Content.postSlug post)))
-----------------------------------------------------------------------------
copyAriaLabel :: CopyStatus -> MisoString
copyAriaLabel = \case
  NotCopied -> "Copy link to clipboard"
  Copied    -> "Link copied"
-----------------------------------------------------------------------------
copyTitle :: CopyStatus -> MisoString
copyTitle = \case
  NotCopied -> "Copy link"
  Copied    -> "Copied"
-----------------------------------------------------------------------------
copyIcon :: CopyStatus -> Node context
copyIcon = \case
  NotCopied -> chainLinkIcon
  Copied    -> checkIcon
-----------------------------------------------------------------------------
postNavigation :: Post -> [Node context]
postNavigation post
  | older == Nothing && newer == Nothing = []
  | otherwise =
      [ H.nav_
          [ textProp "aria-label" "Post navigation"
          , P.class_ "mt-12 grid grid-cols-2 gap-3 border-t border-hairline pt-6 dark:border-neutral-800"
          ]
          [ maybe (H.span_ [] []) (link False) older
          , maybe (H.span_ [] []) (link True) newer
          ]
      ]
  where
    (older, newer) = Content.neighboringPosts post
    link right neighbor =
      internalLink (Post (Content.postSection neighbor) (ms (Content.postSlug neighbor)))
        [ P.class_
            ( "group flex flex-col gap-1 rounded-md border border-hairline px-4 py-3 no-underline transition-colors hover:border-coral dark:border-neutral-800 "
                <> if right then "items-end text-right" else "items-start text-left"
            )
        ]
        [ H.span_
            [ P.class_ "text-[10px] uppercase tracking-[0.07em] text-neutral-600 dark:text-neutral-400" ]
            [ text (if right then "Newer" else "Older") ]
        , H.span_
            [ P.class_ "font-instrument text-[15px] leading-snug text-ink group-hover:text-coral dark:text-neutral-200 dark:group-hover:text-coral-bright" ]
             [ text (ms (Content.postTitle neighbor)) ]
        ]
