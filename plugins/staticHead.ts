import type { Plugin } from 'vite'

import { staticHeadMarkup } from '../src/staticHead.ts'

const marker = '<!--static-head-->'

// Menyisipkan bagian head yang sama di semua halaman (favicon, feed, preload
// font, skrip anti-flash) ke index.html, template setiap halaman.
export const staticHead = (): Plugin => ({
  name: 'site-static-head',
  transformIndexHtml: {
    order: 'pre',
    handler(html) {
      if (!html.includes(marker)) {
        throw new Error(`index.html has no ${marker} marker`)
      }
      return html.replace(marker, () => staticHeadMarkup)
    },
  },
})
