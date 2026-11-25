import { Array, Data, Effect, Option } from 'effect'

import { floatsPerVertex, hollowVertexCount } from './geometry'
import { roundHalfEven } from './rounding'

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
  const reader = { bytePosition: 0, accumulator: 0, accumulatedBits: 0 }
  const read = (width: number): number => {
    while (reader.accumulatedBits < width) {
      reader.accumulator |=
        (bytes.at(reader.bytePosition) ?? 0) << reader.accumulatedBits
      reader.bytePosition += 1
      reader.accumulatedBits += 8
    }
    const value = reader.accumulator & ((1 << width) - 1)
    reader.accumulator >>>= width
    reader.accumulatedBits -= width
    return value
  }
  return Option.some(
    Float32Array.from(
      { length: hollowVertexCount * floatsPerVertex },
      (_, index) => {
        const field = index % floatsPerVertex
        const bits = read(fieldWidth(field))
        return field === coordinatesPerVertex
          ? bits
          : (bits - coordinateOffset) / coordinateScale
      },
    ),
  )
}
