import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join, relative, resolve, sep } from 'node:path'
import type { Plugin } from 'vite'

import { socialDirectory } from '../src/config.ts'

const UNSERVED_ROOT_FILES: ReadonlySet<string> = new Set([
  'index.html',
  'index.js',
  'styles.css',
])

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.otf': 'font/otf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}

const listFiles = (root: string, directory: string): ReadonlyArray<string> =>
  readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    return entry.isDirectory()
      ? listFiles(root, path)
      : [relative(root, path).split(sep).join('/')]
  })

const servedFiles = (root: string): ReadonlyArray<string> =>
  listFiles(root, root).filter(name => !UNSERVED_ROOT_FILES.has(name))

const publishedFiles = (root: string): ReadonlyArray<string> =>
  servedFiles(root).filter(
    name => !`/${name}`.startsWith(`${socialDirectory}/`),
  )

const fileForRequestPath = (
  root: string,
  requestPath: string,
): string | undefined => {
  const name = requestPath.replace(/^\/+/, '')
  if (UNSERVED_ROOT_FILES.has(name)) {
    return undefined
  }
  const file = resolve(root, name)
  const isInsideRoot = file.startsWith(`${resolve(root)}${sep}`)
  return isInsideRoot && existsSync(file) && statSync(file).isFile()
    ? file
    : undefined
}

const decodePath = (rawUrl: string): string | undefined => {
  try {
    return decodeURIComponent(new URL(rawUrl, 'http://localhost').pathname)
  } catch {
    return undefined
  }
}

export const staticFiles = ({
  directory,
}: Readonly<{ directory: string }>): Plugin => ({
  name: 'site-static-files',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const requestPath = decodePath(request.url ?? '/')
      const file =
        requestPath === undefined
          ? undefined
          : fileForRequestPath(directory, requestPath)
      if (
        file === undefined ||
        (request.method !== 'GET' && request.method !== 'HEAD')
      ) {
        next()
        return
      }
      response.setHeader(
        'Content-Type',
        CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
      )
      response.end(readFileSync(file))
    })
  },
  generateBundle() {
    if (this.environment.name !== 'client') {
      return
    }
    publishedFiles(directory).forEach(name => {
      this.emitFile({
        type: 'asset',
        fileName: name,
        source: readFileSync(join(directory, name)),
      })
    })
  },
})
