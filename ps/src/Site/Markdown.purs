module Site.Markdown
  ( postOpeningSliceBlocks
  , postSliceBlocks
  , contentScrollId
  , pageViewId
  , seaFooterId
  , seaCanvasId
  , normalizeLabel
  , topLevelBlocks
  , sliceBlocks
  , renderImage
  , renderedHeadingTag
  , headingIdLevel
  , slugifyHeading
  , headingIds
  ) where

import Prelude

import Data.Array as Array
import Data.Either (fromRight)
import Data.Foldable (foldl)
import Data.Function.Uncurried (Fn2, Fn3, mkFn2, mkFn3)
import Data.Maybe (Maybe(..), fromMaybe)
import Data.Nullable (Nullable, toMaybe)
import Data.String as String
import Data.String.CodeUnits as CodeUnits
import Data.String.Regex (Regex, regex, replace, split)
import Data.String.Regex.Flags (global, unicode)
import Data.String.Regex.Unsafe (unsafeRegex)
import Site.Markup (escapeHtml)

foreign import postOpeningSliceBlocks :: Int

foreign import postSliceBlocks :: Int

foreign import contentScrollId :: String

foreign import pageViewId :: String

foreign import seaFooterId :: String

foreign import seaCanvasId :: String

foreign import normalizeLabel :: String -> String

type BlockScan t = { closed :: Array (Array t), open :: Array t, depth :: Int }

topLevelBlocks :: forall t. Fn2 (t -> Int) (Array t) (Array (Array t))
topLevelBlocks = mkFn2 \nesting tokens ->
  let
    step :: BlockScan t -> t -> BlockScan t
    step state token =
      let
        open = Array.snoc state.open token
        depth = state.depth + nesting token
      in
        if depth == 0 then { closed: Array.snoc state.closed open, open: [], depth }
        else state { open = open, depth = depth }

    scan = foldl step { closed: [], open: [], depth: 0 } tokens
  in
    if Array.null scan.open then scan.closed else Array.snoc scan.closed scan.open

chunksOf :: forall a. Int -> Array a -> Array (Array a)
chunksOf size items
  | Array.null items = []
  | otherwise = Array.cons (Array.take size items) (chunksOf size (Array.drop size items))

sliceBlocks :: forall b. Array b -> Array (Array b)
sliceBlocks blocks =
  let
    opening = Array.take postOpeningSliceBlocks blocks
    remainder = Array.drop postOpeningSliceBlocks blocks
  in
    if Array.null opening then [] else Array.cons opening (chunksOf postSliceBlocks remainder)

noDitherSuffix :: String
noDitherSuffix = "#no-dither"

mediaPath :: String -> String
mediaPath source =
  String.toLower (fromMaybe "" (Array.head (split (unsafeRegex "[?#]" mempty) source)))

endsWith :: String -> String -> Boolean
endsWith suffix value =
  let
    valueLength = CodeUnits.length value
    suffixLength = CodeUnits.length suffix
  in
    suffixLength <= valueLength && CodeUnits.drop (valueLength - suffixLength) value == suffix

attribute :: String -> Maybe String -> String
attribute name = case _ of
  Nothing -> ""
  Just value -> " " <> name <> "=\"" <> escapeHtml value <> "\""

plainImage :: String -> String -> Maybe String -> String
plainImage source alt title =
  "<img class=\"markdown-image-plain\" src=\"" <> escapeHtml source <> "\" alt=\"" <> escapeHtml alt <> "\" loading=\"lazy\"" <> attribute "title" title <> ">"

video :: String -> String -> Maybe String -> String
video source alt title =
  "<video class=\"markdown-video-plain\" src=\"" <> escapeHtml source <> "\" controls playsinline preload=\"metadata\" aria-label=\"" <> escapeHtml alt <> "\"" <> attribute "title" title <> "></video>"

ditheredImage :: String -> String -> Maybe String -> String
ditheredImage source alt title =
  "<span class=\"dithered-image dithered-image-inline\" data-dithered-image=\"\"><img class=\"dithered-image-source\" data-dithered-source=\"\" src=\"" <> escapeHtml source <> "\" alt=\"" <> escapeHtml alt <> "\" loading=\"lazy\"" <> attribute "title" title <> "><canvas data-dithered-canvas=\"\" aria-hidden=\"true\"></canvas></span>"

renderImage :: Fn3 String String (Nullable String) String
renderImage = mkFn3 \source alt nullableTitle ->
  let
    title = toMaybe nullableTitle
  in
    if endsWith noDitherSuffix source then
      plainImage (CodeUnits.take (CodeUnits.length source - CodeUnits.length noDitherSuffix) source) alt title
    else if endsWith ".mp4" (mediaPath source) then video source alt title
    else if endsWith ".gif" (mediaPath source) then plainImage source alt title
    else ditheredImage source alt title

renderedHeadingTag :: Int -> String
renderedHeadingTag level
  | level <= 2 = "h2"
  | otherwise = "h" <> show (min level 6)

headingIdLevel :: Int -> Boolean
headingIdLevel level = 2 <= level && level <= 4

nonWord :: Regex
nonWord = fromRight (unsafeRegex "-" mempty) (regex "[^\\p{Letter}\\p{Number}]+" (global <> unicode))

edgeDashes :: Regex
edgeDashes = fromRight (unsafeRegex "-" mempty) (regex "^-+|-+$" (global <> unicode))

slugifyHeading :: String -> String
slugifyHeading label =
  let
    slug = replace edgeDashes "" (replace nonWord "-" (String.toLower (normalizeLabel label)))
  in
    if String.null slug then "heading" else slug

uniqueId :: Array String -> String -> String
uniqueId used base = go 1
  where
  go suffix =
    let
      candidate = if suffix == 1 then base else base <> "-" <> show suffix
    in
      if Array.elem candidate used then go (suffix + 1) else candidate

headingIds :: Array String -> Array String
headingIds labels =
  (foldl assign { used: [ contentScrollId, pageViewId, seaFooterId, seaCanvasId ], ids: [] } labels).ids
  where
  assign state label =
    let
      id = uniqueId state.used (slugifyHeading label)
    in
      { used: Array.snoc state.used id, ids: Array.snoc state.ids id }
