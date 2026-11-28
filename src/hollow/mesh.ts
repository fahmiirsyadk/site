import { Array, Data, Effect, Option } from 'effect'

import {
  floatsPerVertex,
  hollowVertexCount,
} from '../../ps/output/Site.Hollow.Geometry/index.js'
import { roundHalfEven } from '../../ps/output/Site.Hollow.Rounding/index.js'

const coordinateBits = 11
const coordinateOffset = 1024
const coordinateScale = 1000
const regionBits = 3
const coordinatesPerVertex = floatsPerVertex - 1
const bitsPerVertex = coordinatesPerVertex * coordinateBits + regionBits

export const packedMeshByteLength = (vertexCount: number): number =>
  Math.ceil((vertexCount * bitsPerVertex) / 8)

export class HollowMeshOutOfRange extends Data.TaggedError(
  'HollowMeshOutOfRange',
)<{
  readonly vertex: number
  readonly field: number
}> {}

export class HollowMeshIncomplete extends Data.TaggedError(
  'HollowMeshIncomplete',
)<{
  readonly floatCount: number
}> {}

type PackedField = Readonly<{ bits: number; width: number }>

const fieldWidth = (field: number): number =>
  field === coordinatesPerVertex ? regionBits : coordinateBits

const packField = (
  value: number,
  field: number,
): Option.Option<PackedField> => {
  const width = fieldWidth(field)
  const bits =
    field === coordinatesPerVertex
      ? roundHalfEven(value)
      : roundHalfEven(value * coordinateScale) + coordinateOffset
  return bits >= 0 && bits < 2 ** width
    ? Option.some({ bits, width })
    : Option.none()
}

const writeFields = (
  fields: ReadonlyArray<PackedField>,
  byteLength: number,
): Uint8Array => {
  const bytes = new Uint8Array(byteLength)
  fields.reduce((bitPosition, { bits, width }) => {
    Array.makeBy(width, bit => bit)
      .filter(bit => (bits >> bit) & 1)
      .forEach(bit => {
        const position = bitPosition + bit
        const byteIndex = position >> 3
        bytes[byteIndex] = (bytes.at(byteIndex) ?? 0) | (1 << (position & 7))
      })
    return bitPosition + width
  }, 0)
  return bytes
}

export const packHollowMesh = (
  vertices: ReadonlyArray<number>,
): Effect.Effect<Uint8Array, HollowMeshOutOfRange | HollowMeshIncomplete> =>
  Effect.gen(function* () {
    if (vertices.length % floatsPerVertex !== 0) {
      return yield* new HollowMeshIncomplete({ floatCount: vertices.length })
    }
    const packed = vertices.map((value, index) =>
      packField(value, index % floatsPerVertex),
    )
    const maybeFields = Option.all(packed)
    if (Option.isNone(maybeFields)) {
      const index = packed.findIndex(Option.isNone)
      return yield* new HollowMeshOutOfRange({
        vertex: Math.floor(index / floatsPerVertex),
        field: index % floatsPerVertex,
      })
    }
    return writeFields(
      maybeFields.value,
      packedMeshByteLength(vertices.length / floatsPerVertex),
    )
  })

export const decodeHollowMesh = (
  bytes: Uint8Array,
): Option.Option<Float32Array> => {
  if (bytes.length !== packedMeshByteLength(hollowVertexCount)) {
    return Option.none()
  }
  const byteAt = (index: number): number => bytes[index] ?? 0
  const vertices = new Float32Array(hollowVertexCount * floatsPerVertex)
  let bitPosition = 0
  for (let index = 0; index < vertices.length; index++) {
    const field = index % floatsPerVertex
    const width = fieldWidth(field)
    const byteIndex = bitPosition >>> 3
    const window =
      (byteAt(byteIndex) |
        (byteAt(byteIndex + 1) << 8) |
        (byteAt(byteIndex + 2) << 16)) >>>
      (bitPosition & 7)
    const bits = window & ((1 << width) - 1)
    vertices[index] =
      field === coordinatesPerVertex
        ? bits
        : (bits - coordinateOffset) / coordinateScale
    bitPosition += width
  }
  return Option.some(vertices)
}
