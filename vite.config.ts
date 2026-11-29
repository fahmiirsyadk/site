import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

import { plugin as htmlServer } from '@effect/ui/html/HtmlServerVite'
import tailwindcss from '@tailwindcss/vite'

import { siteContent } from './plugins/contentPlugin.ts'
import { hollowMesh } from './plugins/hollowMesh.ts'
import { socialCards } from './plugins/socialCards.ts'
import { staticFiles } from './plugins/staticFiles.ts'
import { staticHead } from './plugins/staticHead.ts'

import { siteUrl } from '#ps/Site.Config'

const contentDirectory = fileURLToPath(new URL('./content', import.meta.url))
const staticDirectory = fileURLToPath(new URL('./static', import.meta.url))
const bundleDirectory = 'bundle'

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/client',
    assetsDir: bundleDirectory,
  },
  plugins: [
    siteContent({ directory: contentDirectory }),
    staticFiles({ directory: staticDirectory }),
    hollowMesh(),
    socialCards({ contentDirectory, staticDirectory }),
    tailwindcss(),
    staticHead(),
    htmlServer({ entry: '/app/entry.server.ts', origin: siteUrl }),
  ],
  optimizeDeps: {
    entries: ['app/entry.ts'],
  },
})
