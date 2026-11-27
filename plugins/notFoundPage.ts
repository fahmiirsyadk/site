import { renameSync, rmdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'

import { notFoundPath } from '../src/config.ts'

export const notFoundPage = (): Plugin => ({
  name: 'site-not-found-page',
  buildApp: {
    order: 'post',
    handler(builder) {
      const client = builder.environments['client']
      if (client === undefined) {
        throw new Error('the build has no client environment')
      }
      const page = join(
        resolve(client.config.root, client.config.build.outDir),
        notFoundPath,
      )
      renameSync(join(page, 'index.html'), `${page}.html`)
      rmdirSync(page)
      return Promise.resolve()
    },
  },
})
