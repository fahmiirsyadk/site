import { Effect, Exit, Option } from 'effect'
import { createHash } from 'node:crypto'
import { describe, expect, test } from 'vitest'

import {
  floatsPerVertex,
  hollowVertexCount,
  hollowVertices,
} from '../../ps/output/Site.Hollow.Geometry/index.js'
import { decodeHollowMesh, packHollowMesh, packedMeshByteLength } from './mesh'

const vertices = hollowVertices()

const decoded = (bytes: Uint8Array): Float32Array =>
  Option.getOrThrow(decodeHollowMesh(bytes))

describe('the hollow geometry', () => {
  test('has four shells, two rims and a cube', () => {
    expect(hollowVertexCount).toBe(43812)
    expect(vertices).toHaveLength(hollowVertexCount * floatsPerVertex)
  })

  test('starts at the outer shell pole and ends at the cube far corner', () => {
    expect(vertices.slice(0, 7)).toEqual([-1, 0, 0, -1, 0, 0, 0])
    expect(vertices.slice(-7)).toEqual([0.2, 0.2, -0.2, 0, 0, -1, 6])
  })

  test('gives every vertex a unit normal and a known region', () => {
    const badVertices = Array.from({ length: hollowVertexCount }, (_, vertex) =>
      vertices.slice(vertex * 7, vertex * 7 + 7),
    ).filter(([, , , nx = 0, ny = 0, nz = 0, region = -1]) => {
      const length = Math.hypot(nx, ny, nz)
      return (
        Math.abs(length - 1) > 1e-9 || ![0, 1, 2, 3, 4, 5, 6].includes(region)
      )
    })

    expect(badVertices).toEqual([])
  })
})

describe('the packed mesh', () => {
  const bytes = Effect.runSync(packHollowMesh(vertices))

  test('is byte for byte the mesh the live build generated', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(
      '7f5888d4e21e46371c27ea7f063f4509227c937a817b2e322422cc937748660b',
    )
  })

  test('is 69 bits a vertex', () => {
    expect(bytes.length).toBe(377879)
    expect(packedMeshByteLength(hollowVertexCount)).toBe(bytes.length)
  })

  test('decodes to the geometry within a thousandth', () => {
    const mesh = decoded(bytes)
    const worst = vertices.reduce(
      (largest, value, index) =>
        Math.max(largest, Math.abs((mesh.at(index) ?? Number.NaN) - value)),
      0,
    )

    expect(mesh).toHaveLength(vertices.length)
    expect(worst).toBeLessThanOrEqual(0.0005 + 1e-7)
  })

  test('keeps the regions exact', () => {
    const mesh = decoded(bytes)
    const regionsDiffer = Array.from(
      { length: hollowVertexCount },
      (_, vertex) => vertex * 7 + 6,
    ).some(index => mesh.at(index) !== vertices.at(index))

    expect(regionsDiffer).toBe(false)
  })

  test('is refused when truncated or padded', () => {
    expect(Option.isNone(decodeHollowMesh(bytes.slice(0, -1)))).toBe(true)
    expect(
      Option.isNone(decodeHollowMesh(new Uint8Array(bytes.length + 1))),
    ).toBe(true)
    expect(Option.isNone(decodeHollowMesh(new Uint8Array(0)))).toBe(true)
  })

  test('cannot hold a coordinate beyond its range or a partial vertex', () => {
    const tooFar = [1.024, 0, 0, 1, 0, 0, 0]
    const unknownRegion = [0, 0, 0, 1, 0, 0, 8]

    expect(Exit.isFailure(Effect.runSyncExit(packHollowMesh(tooFar)))).toBe(
      true,
    )
    expect(
      Exit.isFailure(Effect.runSyncExit(packHollowMesh(unknownRegion))),
    ).toBe(true)
    expect(Exit.isFailure(Effect.runSyncExit(packHollowMesh([0, 0, 0])))).toBe(
      true,
    )
    expect(
      Exit.isSuccess(
        Effect.runSyncExit(packHollowMesh([1.023, -1.024, 0, 0, 0, 0, 7])),
      ),
    ).toBe(true)
  })
})
