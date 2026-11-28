import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

import { siteContent } from './plugins/contentPlugin.ts'

const contentDirectory = fileURLToPath(new URL('./content', import.meta.url))

export default defineConfig({
  plugins: [siteContent({ directory: contentDirectory })],
  test: {
    include: ['app/**/*.test.ts', 'plugins/**/*.test.ts'],
    environment: 'happy-dom',
    // View yang dirender memuat gambar dan stylesheet; happy-dom tidak perlu
    // mengambilnya, dan tanpa ini ia mencoba localhost:3000.
    environmentOptions: {
      happyDOM: {
        settings: {
          disableCSSFileLoading: true,
          disableJavaScriptFileLoading: true,
          disableIframePageLoading: true,
          handleDisabledFileLoadingAsSuccess: true,
        },
      },
    },
  },
})
