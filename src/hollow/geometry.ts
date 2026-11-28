import * as Geometry from '../../ps/output/Site.Hollow.Geometry/index.js'

// Implementasinya ditulis di PureScript (ps/src/Site/Hollow/Geometry.purs). Anotasi di
// bawah adalah kontraknya: tsc menolak bila tipe hasil generator
// (ps/output/*/index.d.ts) tidak cocok dengan API yang dipakai modul lain.
export const floatsPerVertex: number = Geometry.floatsPerVertex

export const hollowVertexCount: number = Geometry.hollowVertexCount

export const hollowVertices: () => ReadonlyArray<number> =
  Geometry.hollowVertices
