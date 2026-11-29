module Site.Config where

import Prelude

siteName :: String
siteName = "Faah"

siteUrl :: String
siteUrl = "https://faah.me"

siteDescription :: String
siteDescription = "Notes on systems, software, and the long arc of building things that last."

socialDirectory :: String
socialDirectory = "/assets/social"

defaultSocialImage :: String
defaultSocialImage = socialDirectory <> "/default.png"

socialCardWidth :: Int
socialCardWidth = 1200

socialCardHeight :: Int
socialCardHeight = 630

socialCardMime :: String
socialCardMime = "image/png"

feedPath :: String
feedPath = "/feed.xml"

sitemapPath :: String
sitemapPath = "/sitemap.xml"

notFoundPath :: String
notFoundPath = "/404"

hollowMeshPath :: String
hollowMeshPath = "/hollow-mesh.bin"

brandMark :: String
brandMark = "Fa—h"

emailAddress :: String
emailAddress = "hello@faah.me"

githubUsername :: String
githubUsername = "fahmiirsyadk"

githubProfileUrl :: String
githubProfileUrl = "https://github.com/" <> githubUsername

githubAvatarUrl :: String
githubAvatarUrl = "https://avatars.githubusercontent.com/u/17546686?v=4&s=64"

githubDisplayName :: String
githubDisplayName = "fa-h"

githubLocation :: String
githubLocation = "Indonesia"

contentScrollId :: String
contentScrollId = "content-scroll"

contentScrollSelector :: String
contentScrollSelector = "#" <> contentScrollId

pageViewId :: String
pageViewId = "page-view"

seaFooterId :: String
seaFooterId = "sea-footer"

seaCanvasId :: String
seaCanvasId = "sea-canvas"

routeMotionKey :: String
routeMotionKey = "route-motion"

routeMotionIdle :: String
routeMotionIdle = "idle"

routeMotionLeaving :: String
routeMotionLeaving = "leaving"

routeLeaveMilliseconds :: Number
routeLeaveMilliseconds = 250.0

postOpeningSliceBlocks :: Int
postOpeningSliceBlocks = 4

postSliceBlocks :: Int
postSliceBlocks = 6

postSliceMilliseconds :: Number
postSliceMilliseconds = 60.0

hollowMarkClass :: String
hollowMarkClass = "hollow-mark"

labInteractionKey :: String
labInteractionKey = "lab-interaction"

labInteractionIdle :: String
labInteractionIdle = "idle"

labInteractionHovered :: String
labInteractionHovered = "hovered"

internalLinkKey :: String
internalLinkKey = "internal-link"

darkClassName :: String
darkClassName = "dark"

prefersDarkQuery :: String
prefersDarkQuery = "(prefers-color-scheme: dark)"

reducedMotionQuery :: String
reducedMotionQuery = "(prefers-reduced-motion: reduce)"

themeStorageKey :: String
themeStorageKey = "theme"

ditheredImageSelector :: String
ditheredImageSelector = "[data-dithered-image]"

ditheredSourceSelector :: String
ditheredSourceSelector = "img[data-dithered-source]"

ditheredCanvasSelector :: String
ditheredCanvasSelector = "canvas[data-dithered-canvas]"

initializedAttribute :: String
initializedAttribute = "data-dither-initialized"

readyAttribute :: String
readyAttribute = "data-dither-ready"

fallbackAttribute :: String
fallbackAttribute = "data-dither-fallback"

inkProperty :: String
inkProperty = "--dither-ink"
