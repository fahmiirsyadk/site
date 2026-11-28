-- | Geometri mesh hollow: cangkang bola luar dan dalam, dua bibir (rim), dan kubus di
-- | dalamnya, dipak menjadi vertex berisi 7 float (posisi, normal, region).
-- |
-- | Dipakai dari TypeScript lewat `src/hollow/geometry.ts`. Urutan operasi float
-- | dijaga persis seperti versi TypeScript lama supaya `/hollow-mesh.bin` tetap
-- | bit-identik (floating point tidak asosiatif), jadi `a * b * c` ditulis sebagai
-- | `(a * b) * c` dan seterusnya.
module Site.Hollow.Geometry
  ( floatsPerVertex
  , hollowVertexCount
  , hollowVertices
  ) where

import Prelude

import Data.Array (concat, concatMap, range)
import Data.Int (toNumber)
import Data.Number (cos, pi, sin, sqrt)
import Data.Unit (Unit)

type Vec3 = { x :: Number, y :: Number, z :: Number }

type Corner = { position :: Vec3, normal :: Vec3 }

radialSegments :: Int
radialSegments = 28

ringSegments :: Int
ringSegments = 64

outerRadius :: Number
outerRadius = 1.0

innerRadius :: Number
innerRadius = 0.94

cubeHalfSize :: Number
cubeHalfSize = 0.2

cubeRegion :: Number
cubeRegion = 6.0

floatsPerVertex :: Int
floatsPerVertex = 7

hollowVertexCount :: Int
hollowVertexCount =
  4 * radialSegments * ringSegments * 2 * 3
    + 2 * ringSegments * 2 * 3
    + 6 * 2 * 3

-- | Sama seperti `indices` di TypeScript: 0 sampai count - 1.
indices :: Int -> Array Int
indices count = range 0 (count - 1)

spherePoint :: Number -> Number -> Number -> Number -> Vec3
spherePoint radius side theta phi =
  { x: (side * radius) * cos theta
  , y: (radius * sin theta) * cos phi
  , z: (radius * sin theta) * sin phi
  }

surfaceNormal :: Number -> Vec3 -> Vec3
surfaceNormal direction p =
  { x: (p.x / magnitude) * direction
  , y: (p.y / magnitude) * direction
  , z: (p.z / magnitude) * direction
  }
  where
  magnitude = sqrt (p.x * p.x + p.y * p.y + p.z * p.z)

cornerFloats :: Number -> Corner -> Array Number
cornerFloats region corner =
  [ corner.position.x
  , corner.position.y
  , corner.position.z
  , corner.normal.x
  , corner.normal.y
  , corner.normal.z
  , region
  ]

triangle :: Corner -> Corner -> Corner -> Number -> Array Number
triangle a b c region = concatMap (cornerFloats region) [ a, b, c ]

-- | Sudut ring dalam radian: `(ring / ringSegments) * Math.PI * 2`.
ringAngle :: Int -> Number
ringAngle ring = (toNumber ring / toNumber ringSegments) * pi * 2.0

surfaceCell :: Number -> Number -> Number -> Number -> Int -> Int -> Array Number
surfaceCell radius side direction region radial ring =
  triangle (corner a) (corner b) (corner c) region
    <> triangle (corner c) (corner b) (corner d) region
  where
  thetaA = (toNumber radial / toNumber radialSegments) * pi * 0.5
  thetaB = (toNumber (radial + 1) / toNumber radialSegments) * pi * 0.5
  phiA = ringAngle ring
  phiB = ringAngle (ring + 1)
  a = spherePoint radius side thetaA phiA
  b = spherePoint radius side thetaB phiA
  c = spherePoint radius side thetaA phiB
  d = spherePoint radius side thetaB phiB
  corner point = { position: point, normal: surfaceNormal direction point }

surface :: Number -> Number -> Number -> Number -> Array Number
surface radius side direction region =
  concatMap
    ( \radial ->
        concatMap
          (\ring -> surfaceCell radius side direction region radial ring)
          (indices ringSegments)
    )
    (indices radialSegments)

ringPoint :: Number -> Number -> Vec3
ringPoint radius phi = { x: 0.0, y: radius * cos phi, z: radius * sin phi }

rimCell :: Number -> Number -> Int -> Array Number
rimCell side region ring =
  triangle (corner outerA) (corner innerA) (corner outerB) region
    <> triangle (corner outerB) (corner innerA) (corner innerB) region
  where
  phiA = ringAngle ring
  phiB = ringAngle (ring + 1)
  outerA = ringPoint outerRadius phiA
  outerB = ringPoint outerRadius phiB
  innerA = ringPoint innerRadius phiA
  innerB = ringPoint innerRadius phiB
  corner point = { position: point, normal: { x: negate side, y: 0.0, z: 0.0 } }

rim :: Number -> Number -> Array Number
rim side region = concatMap (rimCell side region) (indices ringSegments)

cubePoint :: Number -> Number -> Number -> Vec3
cubePoint x y z =
  { x: x * cubeHalfSize
  , y: y * cubeHalfSize
  , z: z * cubeHalfSize
  }

cubeFace :: Vec3 -> Vec3 -> Vec3 -> Vec3 -> Vec3 -> Array Number
cubeFace a b c d normal =
  triangle (corner a) (corner b) (corner c) cubeRegion
    <> triangle (corner c) (corner b) (corner d) cubeRegion
  where
  corner point = { position: point, normal }

cube :: Array Number
cube =
  concat
    [ cubeFace
        (cubePoint 1.0 (-1.0) (-1.0))
        (cubePoint 1.0 1.0 (-1.0))
        (cubePoint 1.0 (-1.0) 1.0)
        (cubePoint 1.0 1.0 1.0)
        { x: 1.0, y: 0.0, z: 0.0 }
    , cubeFace
        (cubePoint (-1.0) (-1.0) 1.0)
        (cubePoint (-1.0) 1.0 1.0)
        (cubePoint (-1.0) (-1.0) (-1.0))
        (cubePoint (-1.0) 1.0 (-1.0))
        { x: -1.0, y: 0.0, z: 0.0 }
    , cubeFace
        (cubePoint (-1.0) 1.0 (-1.0))
        (cubePoint (-1.0) 1.0 1.0)
        (cubePoint 1.0 1.0 (-1.0))
        (cubePoint 1.0 1.0 1.0)
        { x: 0.0, y: 1.0, z: 0.0 }
    , cubeFace
        (cubePoint (-1.0) (-1.0) 1.0)
        (cubePoint (-1.0) (-1.0) (-1.0))
        (cubePoint 1.0 (-1.0) 1.0)
        (cubePoint 1.0 (-1.0) (-1.0))
        { x: 0.0, y: -1.0, z: 0.0 }
    , cubeFace
        (cubePoint 1.0 (-1.0) 1.0)
        (cubePoint 1.0 1.0 1.0)
        (cubePoint (-1.0) (-1.0) 1.0)
        (cubePoint (-1.0) 1.0 1.0)
        { x: 0.0, y: 0.0, z: 1.0 }
    , cubeFace
        (cubePoint (-1.0) (-1.0) (-1.0))
        (cubePoint (-1.0) 1.0 (-1.0))
        (cubePoint 1.0 (-1.0) (-1.0))
        (cubePoint 1.0 1.0 (-1.0))
        { x: 0.0, y: 0.0, z: -1.0 }
    ]

hollowVertices :: Unit -> Array Number
hollowVertices _ =
  concat
    [ surface outerRadius (-1.0) 1.0 0.0
    , surface innerRadius (-1.0) (-1.0) 1.0
    , rim (-1.0) 2.0
    , surface outerRadius 1.0 1.0 3.0
    , surface innerRadius 1.0 (-1.0) 4.0
    , rim 1.0 5.0
    , cube
    ]
