import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

import { siteContent } from './plugins/contentPlugin.ts'

const contentDirectory = fileURLToPath(new URL('../content', import.meta.url))
const shadersDirectory = fileURLToPath(new URL('../shaders', import.meta.url))

export default defineConfig({
  plugins: [siteContent({ directory: contentDirectory })],
  server: {
    fs: {
      allow: [fileURLToPath(new URL('.', import.meta.url)), shadersDirectory],
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'plugins/**/*.test.ts'],
    environment: 'happy-dom',
    setupFiles: ['./src/vitest-setup.ts'],
    server: {
      deps: {
        inline: ['foldkit', '@foldkit/ui', '@foldkit/devtools'],
      },
    },
  },
})
