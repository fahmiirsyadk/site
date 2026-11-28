import * as Geometry from '../../ps/output/Site.Hollow.Geometry/index.js'

export const floatsPerVertex: number = Geometry.floatsPerVertex

export const hollowVertexCount: number = Geometry.hollowVertexCount

export const hollowVertices: () => ReadonlyArray<number> =
  Geometry.hollowVertices
