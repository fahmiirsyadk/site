const radialSegments = 28
const ringSegments = 64
const outerRadius = 1
const innerRadius = 0.94
const cubeHalfSize = 0.2

export const floatsPerVertex = 7

export const hollowVertexCount =
  4 * radialSegments * ringSegments * 2 * 3 +
  2 * ringSegments * 2 * 3 +
  6 * 2 * 3

type Point = readonly [number, number, number]

const spherePoint = (
  radius: number,
  side: number,
  theta: number,
  phi: number,
): Point => [
  side * radius * Math.cos(theta),
  radius * Math.sin(theta) * Math.cos(phi),
  radius * Math.sin(theta) * Math.sin(phi),
]

const surfaceNormal = (direction: number, [x, y, z]: Point): Point => {
  const magnitude = Math.sqrt(x * x + y * y + z * z)
  return [
    (x / magnitude) * direction,
    (y / magnitude) * direction,
    (z / magnitude) * direction,
  ]
}

type Corner = readonly [position: Point, normal: Point]

const triangle = (
  corners: readonly [Corner, Corner, Corner],
  region: number,
): ReadonlyArray<number> =>
  corners.flatMap(([position, normal]) => [...position, ...normal, region])

const indices = (count: number): ReadonlyArray<number> =>
  Array.from({ length: count }, (_, index) => index)

const ringAngle = (ring: number): number => (ring / ringSegments) * Math.PI * 2

const surfaceCell = (
  radius: number,
  side: number,
  direction: number,
  region: number,
  radial: number,
  ring: number,
): ReadonlyArray<number> => {
  const thetaA = (radial / radialSegments) * Math.PI * 0.5
  const thetaB = ((radial + 1) / radialSegments) * Math.PI * 0.5
  const phiA = ringAngle(ring)
  const phiB = ringAngle(ring + 1)
  const a = spherePoint(radius, side, thetaA, phiA)
  const b = spherePoint(radius, side, thetaB, phiA)
  const c = spherePoint(radius, side, thetaA, phiB)
  const d = spherePoint(radius, side, thetaB, phiB)
  const corner = (point: Point): Corner => [
    point,
    surfaceNormal(direction, point),
  ]
  return [
    ...triangle([corner(a), corner(b), corner(c)], region),
    ...triangle([corner(c), corner(b), corner(d)], region),
  ]
}

const surface = (
  radius: number,
  side: number,
  direction: number,
  region: number,
): ReadonlyArray<number> =>
  indices(radialSegments).flatMap(radial =>
    indices(ringSegments).flatMap(ring =>
      surfaceCell(radius, side, direction, region, radial, ring),
    ),
  )

const rimCell = (
  side: number,
  region: number,
  ring: number,
): ReadonlyArray<number> => {
  const phiA = ringAngle(ring)
  const phiB = ringAngle(ring + 1)
  const ringPoint = (radius: number, phi: number): Point => [
    0,
    radius * Math.cos(phi),
    radius * Math.sin(phi),
  ]
  const outerA = ringPoint(outerRadius, phiA)
  const outerB = ringPoint(outerRadius, phiB)
  const innerA = ringPoint(innerRadius, phiA)
  const innerB = ringPoint(innerRadius, phiB)
  const corner = (point: Point): Corner => [point, [-side, 0, 0]]
  return [
    ...triangle([corner(outerA), corner(innerA), corner(outerB)], region),
    ...triangle([corner(outerB), corner(innerA), corner(innerB)], region),
  ]
}

const rim = (side: number, region: number): ReadonlyArray<number> =>
  indices(ringSegments).flatMap(ring => rimCell(side, region, ring))

const cubeRegion = 6

const cubePoint = (x: number, y: number, z: number): Point => [
  x * cubeHalfSize,
  y * cubeHalfSize,
  z * cubeHalfSize,
]

const cubeFace = (
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  normal: Point,
): ReadonlyArray<number> => {
  const corner = (point: Point): Corner => [point, normal]
  return [
    ...triangle([corner(a), corner(b), corner(c)], cubeRegion),
    ...triangle([corner(c), corner(b), corner(d)], cubeRegion),
  ]
}

const cube: ReadonlyArray<number> = [
  ...cubeFace(
    cubePoint(1, -1, -1),
    cubePoint(1, 1, -1),
    cubePoint(1, -1, 1),
    cubePoint(1, 1, 1),
    [1, 0, 0],
  ),
  ...cubeFace(
    cubePoint(-1, -1, 1),
    cubePoint(-1, 1, 1),
    cubePoint(-1, -1, -1),
    cubePoint(-1, 1, -1),
    [-1, 0, 0],
  ),
  ...cubeFace(
    cubePoint(-1, 1, -1),
    cubePoint(-1, 1, 1),
    cubePoint(1, 1, -1),
    cubePoint(1, 1, 1),
    [0, 1, 0],
  ),
  ...cubeFace(
    cubePoint(-1, -1, 1),
    cubePoint(-1, -1, -1),
    cubePoint(1, -1, 1),
    cubePoint(1, -1, -1),
    [0, -1, 0],
  ),
  ...cubeFace(
    cubePoint(1, -1, 1),
    cubePoint(1, 1, 1),
    cubePoint(-1, -1, 1),
    cubePoint(-1, 1, 1),
    [0, 0, 1],
  ),
  ...cubeFace(
    cubePoint(-1, -1, -1),
    cubePoint(-1, 1, -1),
    cubePoint(1, -1, -1),
    cubePoint(1, 1, -1),
    [0, 0, -1],
  ),
]

export const hollowVertices = (): ReadonlyArray<number> => [
  ...surface(outerRadius, -1, 1, 0),
  ...surface(innerRadius, -1, -1, 1),
  ...rim(-1, 2),
  ...surface(outerRadius, 1, 1, 3),
  ...surface(innerRadius, 1, -1, 4),
  ...rim(1, 5),
  ...cube,
]
