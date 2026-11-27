-- | Simulasi laut footer: waktu frame, gerak kubus yang mengejar target (drag, kecepatan,
-- | hover lab), tata letak render, dan uniform shader per frame.
-- |
-- | Dipakai dari TypeScript lewat `src/sea/simulation.ts`. `seaFrame` dan `applyPointer`
-- | jalan tiap frame animasi, jadi fungsi berargumen banyak memakai `FnN` (satu panggilan
-- | JS biasa, tanpa currying) dan modul ini memanggilnya langsung dengan `runFnN`.
-- | `min`/`max` dari `Data.Number` adalah `Math.min`/`Math.max` (NaN merambat), tidak
-- | seperti `min`/`max` Prelude.
module Site.Sea.Simulation
  ( FrameTiming
  , Point
  , Size
  , SeaMotion
  , MotionStep
  , RenderLayout
  , PointerKind(..)
  , SeaPointer
  , Drag
  , SeaState
  , SeaUniforms
  , SeaInput
  , frameTiming
  , initialSeaMotion
  , cubeBounds
  , dragTarget
  , retarget
  , stepMotion
  , renderLayout
  , initialSeaState
  , applyPointer
  , seaFrame
  , isSameUniforms
  ) where

import Prelude hiding (min, max)

import Data.Function.Uncurried (Fn2, Fn3, Fn4, mkFn2, mkFn3, mkFn4, runFn2, runFn3, runFn4)
import Data.Number as N
import EffectTS.TaggedUnion (TaggedUnion, case_, on, tagged)

type FrameTiming = { seconds :: Number, duration :: Number, intro :: Number }

type Point = { x :: Number, y :: Number }

type Size = { width :: Number, height :: Number }

type SeaMotion =
  { target :: Point
  , smooth :: Point
  , previous :: Point
  , velocity :: Point
  , labHover :: Number
  }

type MotionStep = { isDragging :: Boolean, duration :: Number, labHoverTarget :: Number }

type RenderLayout =
  { canvasWidth :: Number
  , canvasHeight :: Number
  , pixelRatio :: Number
  , sceneWidth :: Number
  , sceneHeight :: Number
  }

-- | Nullary di runtime berupa string ("Down" | "Move" | "Up").
data PointerKind = Down | Move | Up

type SeaPointer = { kind :: PointerKind, position :: Point, size :: Size }

-- | Di runtime `{ _tag: "Released" }` atau `{ _tag: "Dragging", start, base }`.
type Drag = TaggedUnion
  ( "Released" :: {}
  , "Dragging" :: { start :: Point, base :: Point }
  )

type SeaState = { motion :: SeaMotion, previousFrameTime :: Number, drag :: Drag }

type SeaUniforms =
  { time :: Number
  , resolution :: Point
  , cube :: Point
  , velocity :: Point
  , dark :: Number
  , intro :: Number
  , labHover :: Number
  }

type SeaInput =
  { timestamp :: Number
  , startedAt :: Number
  , labHoverTarget :: Number
  , scene :: Size
  , isDark :: Boolean
  , reduceMotion :: Boolean
  }

longestFrameMilliseconds :: Number
longestFrameMilliseconds = 40.0

introSeconds :: Number
introSeconds = 2.0

frameTiming :: Fn3 Number Number Number FrameTiming
frameTiming = mkFn3 \timestamp previousTimestamp startedAt ->
  let
    seconds = (timestamp - startedAt) / 1000.0
  in
    { seconds
    , duration: N.min (timestamp - previousTimestamp) longestFrameMilliseconds
    , intro: N.min 1.0 (seconds / introSeconds)
    }

origin :: Point
origin = { x: 0.0, y: 0.0 }

initialSeaMotion :: Number -> SeaMotion
initialSeaMotion labHover =
  { target: origin
  , smooth: origin
  , previous: origin
  , velocity: origin
  , labHover
  }

clamp :: Number -> Number -> Number -> Number
clamp lower upper value = N.max lower (N.min upper value)

cubeBounds :: { x :: { lower :: Number, upper :: Number }, y :: { lower :: Number, upper :: Number } }
cubeBounds =
  { x: { lower: -7.0, upper: 7.0 }
  , y: { lower: 0.0, upper: 11.0 }
  }

dragReach :: Point
dragReach = { x: 10.0, y: 8.0 }

dragTarget :: Fn4 Point Point Point Size Point
dragTarget = mkFn4 \base start current size ->
  { x: base.x + ((current.x - start.x) / N.max 1.0 size.width) * dragReach.x
  , y: base.y - ((current.y - start.y) / N.max 1.0 size.height) * dragReach.y
  }

retarget :: Fn2 SeaMotion Point SeaMotion
retarget = mkFn2 \motion target ->
  motion
    { target =
        { x: clamp cubeBounds.x.lower cubeBounds.x.upper target.x
        , y: clamp cubeBounds.y.lower cubeBounds.y.upper target.y
        }
    }

chaseRate :: Number
chaseRate = 0.05

velocityRate :: Number
velocityRate = 0.06

releasedDamping :: Number
releasedDamping = 0.95

labHoverRate :: Number
labHoverRate = 0.003

-- | Satu sumbu: `smooth` mengejar `target`, kecepatan dihaluskan dari selisih per frame.
stepAxis :: Number -> Number -> Number -> Number -> Number -> { smooth :: Number, velocity :: Number }
stepAxis target smoothed previous velocity damping =
  let
    smooth = smoothed + (target - smoothed) * chaseRate
    delta = smooth - previous
    next = velocity + (delta * 60.0 - velocity) * velocityRate
  in
    { smooth, velocity: next * damping }

stepMotion :: Fn2 SeaMotion MotionStep SeaMotion
stepMotion = mkFn2 \motion step ->
  let
    damping = if step.isDragging then 1.0 else releasedDamping
    x = stepAxis motion.target.x motion.smooth.x motion.previous.x motion.velocity.x damping
    y = stepAxis motion.target.y motion.smooth.y motion.previous.y motion.velocity.y damping
    smooth = { x: x.smooth, y: y.smooth }
  in
    { target: motion.target
    , smooth
    , previous: smooth
    , velocity: { x: x.velocity, y: y.velocity }
    , labHover:
        motion.labHover
          + (step.labHoverTarget - motion.labHover)
          * N.min 1.0 (step.duration * labHoverRate)
    }

largestPixelRatio :: Number
largestPixelRatio = 1.5

sceneAreaBudget :: Number
sceneAreaBudget = 220000.0

largestSceneRatio :: Number
largestSceneRatio = 0.85

renderLayout :: Fn2 Size Number RenderLayout
renderLayout = mkFn2 \{ width, height } devicePixelRatio ->
  let
    area = N.max 1.0 (width * height)
    pixelRatio = N.min largestPixelRatio (N.max 1.0 devicePixelRatio)
    sceneRatio = N.min largestSceneRatio (N.sqrt (sceneAreaBudget / area))
  in
    { canvasWidth: N.max 1.0 (N.round (width * pixelRatio))
    , canvasHeight: N.max 1.0 (N.round (height * pixelRatio))
    , pixelRatio
    , sceneWidth: N.max 1.0 (N.floor (width * sceneRatio))
    , sceneHeight: N.max 1.0 (N.floor (height * sceneRatio))
    }

released :: Drag
released = tagged @"Released" {}

initialSeaState :: Fn2 Number Number SeaState
initialSeaState = mkFn2 \startedAt labHover ->
  { motion: initialSeaMotion labHover
  , previousFrameTime: startedAt
  , drag: released
  }

applyPointer :: Fn2 SeaState SeaPointer SeaState
applyPointer = mkFn2 \state pointer -> case pointer.kind of
  Down ->
    state
      { drag = tagged @"Dragging" { start: pointer.position, base: state.motion.target }
      }
  Up -> state { drag = released }
  Move ->
    ( case_
        # on @"Released" (\_ -> state)
        # on @"Dragging" \{ start, base } ->
            state
              { motion = runFn2 retarget state.motion
                  (runFn4 dragTarget base start pointer.position pointer.size)
              }
    ) state.drag

isDragging :: Drag -> Boolean
isDragging = case_
  # on @"Released" (\_ -> false)
  # on @"Dragging" (\_ -> true)

resolutionHeightScale :: Number
resolutionHeightScale = 1.92

seaFrame :: Fn2 SeaState SeaInput { state :: SeaState, uniforms :: SeaUniforms }
seaFrame = mkFn2 \state input ->
  let
    timing = runFn3 frameTiming input.timestamp state.previousFrameTime input.startedAt
    motion = runFn2 stepMotion state.motion
      { isDragging: isDragging state.drag
      , duration: timing.duration
      , labHoverTarget: input.labHoverTarget
      }
    resolution = { x: input.scene.width, y: input.scene.height * resolutionHeightScale }
    dark = if input.isDark then 1.0 else 0.0
    uniforms =
      if input.reduceMotion then
        { time: 0.0
        , resolution
        , cube: motion.target
        , velocity: origin
        , dark
        , intro: 1.0
        , labHover: input.labHoverTarget
        }
      else
        { time: timing.seconds
        , resolution
        , cube: motion.smooth
        , velocity: motion.velocity
        , dark
        , intro: timing.intro
        , labHover: motion.labHover
        }
  in
    { state: state { motion = motion, previousFrameTime = input.timestamp }
    , uniforms
    }

isSamePoint :: Point -> Point -> Boolean
isSamePoint left right = left.x == right.x && left.y == right.y

isSameUniforms :: Fn2 SeaUniforms SeaUniforms Boolean
isSameUniforms = mkFn2 \left right ->
  left.time == right.time
    && isSamePoint left.resolution right.resolution
    && isSamePoint left.cube right.cube
    && isSamePoint left.velocity right.velocity
    && left.dark == right.dark
    && left.intro == right.intro
    && left.labHover == right.labHover
