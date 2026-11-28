import { feedPath, hollowMeshPath, siteName } from './config.ts'
import { antiFlashScript } from './theme.ts'

const favicon = '<link rel="icon" href="/favicon.svg" type="image/svg+xml">'

const feedLink = `<link rel="alternate" type="application/rss+xml" title="${siteName} feed" href="${feedPath}">`

const fontPreload = (href: string, type: string): string =>
  `<link rel="preload" href="${href}" as="font" type="${type}" crossorigin="">`

const fontPreloads = [
  fontPreload('/fonts/InterVariable.woff2', 'font/woff2'),
  fontPreload('/fonts/InstrumentSerif-Regular.ttf', 'font/ttf'),
  fontPreload('/fonts/InstrumentSerif-Italic.ttf', 'font/ttf'),
]

const hollowMeshPreload = `<link rel="preload" href="${hollowMeshPath}" as="fetch" crossorigin="">`

export const staticHeadMarkup = [
  favicon,
  feedLink,
  ...fontPreloads,
  hollowMeshPreload,
  `<script>${antiFlashScript}</script>`,
].join('\n')
