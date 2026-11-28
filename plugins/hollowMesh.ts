import { Effect, Option } from 'effect'
import type { Plugin } from 'vite'

import { hollowVertices } from '../ps/output/Site.Hollow.Geometry/index.js'
import { hollowMeshPath } from '../src/config.ts'
import { packHollowMesh } from '../src/hollow/mesh.ts'

export const hollowMeshBytes = (): Uint8Array =>
  Effect.runSync(packHollowMesh(hollowVertices()))

export const hollowMesh = (): Plugin => {
  const packed: { maybeBytes: Option.Option<Uint8Array> } = {
    maybeBytes: Option.none(),
  }
  const bytes = (): Uint8Array =>
    Option.getOrElse(packed.maybeBytes, () => {
      const fresh = hollowMeshBytes()
      packed.maybeBytes = Option.some(fresh)
      return fresh
    })
  return {
    name: 'site-hollow-mesh',
    configureServer(server) {
      server.middlewares.use(hollowMeshPath, (request, response, next) => {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          next()
          return
        }
        response.setHeader('Content-Type', 'application/octet-stream')
        response.end(bytes())
      })
    },
    generateBundle() {
      if (this.environment.name !== 'client') {
        return
      }
      this.emitFile({
        type: 'asset',
        fileName: hollowMeshPath.slice(1),
        source: bytes(),
      })
    },
  }
}
