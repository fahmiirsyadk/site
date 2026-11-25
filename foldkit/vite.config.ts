import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

import { foldkit } from '@foldkit/vite-plugin'
import tailwindcss from '@tailwindcss/vite'

import { siteContent } from './plugins/contentPlugin.ts'
import { hollowMesh } from './plugins/hollowMesh.ts'
import { notFoundPage } from './plugins/notFoundPage.ts'
import { socialCards } from './plugins/socialCards.ts'
import { staticFiles } from './plugins/staticFiles.ts'

const contentDirectory = fileURLToPath(new URL('../content', import.meta.url))
const staticDirectory = fileURLToPath(new URL('../static', import.meta.url))
const shadersDirectory = fileURLToPath(new URL('../shaders', import.meta.url))

export default defineConfig({
  publicDir: false,
  server: {
    fs: {
      allow: [fileURLToPath(new URL('.', import.meta.url)), shadersDirectory],
    },
  },
  plugins: [
    siteContent({ directory: contentDirectory }),
    staticFiles({ directory: staticDirectory }),
    hollowMesh(),
    socialCards({ contentDirectory, staticDirectory }),
    tailwindcss(),
    foldkit({
      ssr: {
        serverEntry: '/src/entry.server.ts',
        clientEntry: '/src/entry.ts',
        build: { prerender: true },
      },
    }),
    notFoundPage(),
  ],
  optimizeDeps: {
    entries: ['src/entry.ts'],
  },
})
