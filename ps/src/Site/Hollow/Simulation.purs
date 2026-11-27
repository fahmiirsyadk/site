-- | Simulasi kubus hollow: gerak sudut (drag, inersia, snap ke putaran penuh), visual
-- | (hover lab, detik animasi), uniform shader per frame, dan ukuran raster canvas.
-- |
-- | Dipakai dari TypeScript lewat `src/hollow/simulation.ts`. Waktu frame dan tipe
-- | pointer dipakai bersama dengan simulasi laut (`Site.Sea.Simulation`). `hollowFrame`
-- | dan `applyPointer` jalan tiap frame, jadi fungsi berargumen banyak memakai `FnN`
-- | dan modul ini memanggilnya langsung dengan `runFnN`. `min`/`max` dari `Data.Number`
-- | adalah `Math.min`/`Math.max` (NaN merambat).
module Site.Hollow.Simulation
  ( HollowMotion
  , HollowVisual
  , HollowState
  , HollowPointerEvent
  , HollowInput
  , HollowUniforms
  , RasterLayout
  , initialHollowMotion
  , stepHollowMotion
  , stepHollowVisual
  , initialHollowState
  , hollowFrame
  , applyPointer
  , isSameUniforms
  , rasterLayout
  ) where

import Prelude hiding (min, max)

import Data.Function.Uncurried (Fn2, Fn5, mkFn2, mkFn5, runFn2, runFn3, runFn5)
import Data.Number as N
import Site.Hollow.Rounding (roundHalfEven)
import Site.Sea.Simulation (PointerKind(..), frameTiming)

type HollowMotion =
  { targetAngle :: Number
  , smoothAngle :: Number
  , angularVelocity :: Number
  , snapAngle :: Number
  , isSnapping :: Boolean
  , isInteractionActive :: Boolean
  }

type HollowVisual = { labHover :: Number, seconds :: Number }

type HollowState =
  { motion :: HollowMotion
  , visual :: HollowVisual
  , previousFrameTime :: Number
  , isDragging :: Boolean
  , dragStartX :: Number
  , dragStartAngle :: Number
  , previousPointerX :: Number
  , previousPointerTime :: Number
  }

type HollowPointerEvent = { kind :: PointerKind, x :: Number, now :: Number, width :: Number }

type HollowInput =
  { timestamp :: Number
  , startedAt :: Number
  , reduceMotion :: Boolean
  , labHoverTarget :: Number
  , canvasWidth :: Number
  , canvasHeight :: Number
  }

type HollowUniforms =
  { angle :: Number
  , cubeAngle :: Number
  , aspect :: Number
  , time :: Number
  , labHover :: Number
  , intro :: Number
  }

type RasterLayout = { canvasWidth :: Number, canvasHeight :: Number }

fullTurn :: Number
fullTurn = N.pi * 2.0

settledVelocity :: Number
settledVelocity = 0.00025

settledDistance :: Number
settledDistance = 0.0005

staleReleaseMilliseconds :: Number
staleReleaseMilliseconds = 80.0

parkedCubeAngle :: Number
parkedCubeAngle = 0.48

introSeconds :: Number
introSeconds = 0.9

minimumPixelRatio :: Number
minimumPixelRatio = 1.0

maximumPixelRatio :: Number
maximumPixelRatio = 6.0

initialHollowMotion :: HollowMotion
initialHollowMotion =
  { targetAngle: 0.0
  , smoothAngle: 0.0
  , angularVelocity: 0.0
  , snapAngle: 0.0
  , isSnapping: false
  , isInteractionActive: false
  }

nearestTurn :: Number -> Number
nearestTurn angle = roundHalfEven (angle / fullTurn) * fullTurn

smoothMotion :: Boolean -> Number -> HollowMotion -> HollowMotion
smoothMotion isInteractionActive frameDuration motion =
  motion
    { smoothAngle =
        motion.smoothAngle
          + (motion.targetAngle - motion.smoothAngle)
          * N.min 1.0 (frameDuration * 0.012)
    , isInteractionActive = isInteractionActive
    }

isSettledAt :: Number -> HollowMotion -> Boolean
isSettledAt snapAngle motion =
  N.abs (motion.targetAngle - snapAngle) < settledDistance
    && N.abs (motion.smoothAngle - snapAngle) < settledDistance

stepSnapping :: Number -> HollowMotion -> HollowMotion
stepSnapping frameDuration motion =
  let
    targetAngle =
      motion.targetAngle
        + (motion.snapAngle - motion.targetAngle)
        * N.min 1.0 (frameDuration * 0.01)
    next = smoothMotion true frameDuration (motion { targetAngle = targetAngle })
  in
    if isSettledAt motion.snapAngle next then initialHollowMotion else next

stepCoasting :: Number -> HollowMotion -> HollowMotion
stepCoasting frameDuration motion =
  let
    targetAngle = motion.targetAngle + motion.angularVelocity * frameDuration
    angularVelocity = motion.angularVelocity * N.pow 0.92 (frameDuration / 16.67)
    shouldSnap = N.abs angularVelocity < settledVelocity
    snapAngle = if shouldSnap then nearestTurn targetAngle else motion.snapAngle
    smoothed = smoothMotion true frameDuration
      { targetAngle
      , smoothAngle: motion.smoothAngle
      , angularVelocity: if shouldSnap then 0.0 else angularVelocity
      , snapAngle
      , isSnapping: shouldSnap
      , isInteractionActive: motion.isInteractionActive
      }
  in
    if shouldSnap && isSettledAt snapAngle smoothed then initialHollowMotion else smoothed

stepHollowMotion
  :: Fn2 { isDragging :: Boolean, frameDuration :: Number, reduceMotion :: Boolean } HollowMotion HollowMotion
stepHollowMotion = mkFn2 \frame motion ->
  if frame.isDragging && frame.reduceMotion then motion { smoothAngle = motion.targetAngle }
  else if frame.isDragging then smoothMotion true frame.frameDuration motion
  else if frame.reduceMotion then
    let
      parked = nearestTurn motion.targetAngle
    in
      initialHollowMotion { targetAngle = parked, smoothAngle = parked }
  else if motion.isSnapping then stepSnapping frame.frameDuration motion
  else stepCoasting frame.frameDuration motion

stepHollowVisual :: Fn5 Number Number Boolean Boolean HollowVisual HollowVisual
stepHollowVisual = mkFn5 \frameDuration labHoverTarget isInteractionActive reduceMotion visual ->
  { labHover:
      if reduceMotion then labHoverTarget
      else visual.labHover
        + (labHoverTarget - visual.labHover) * N.min 1.0 (frameDuration * 0.003)
  , seconds:
      if isInteractionActive || reduceMotion then visual.seconds
      else visual.seconds + frameDuration / 1000.0
  }

initialHollowState :: Number -> HollowState
initialHollowState startedAt =
  { motion: initialHollowMotion
  , visual: { labHover: 0.0, seconds: 0.0 }
  , previousFrameTime: startedAt
  , isDragging: false
  , dragStartX: 0.0
  , dragStartAngle: 0.0
  , previousPointerX: 0.0
  , previousPointerTime: 0.0
  }

hollowFrame :: Fn2 HollowState HollowInput { state :: HollowState, uniforms :: HollowUniforms }
hollowFrame = mkFn2 \state input ->
  let
    timing = runFn3 frameTiming input.timestamp state.previousFrameTime input.startedAt
    motion = runFn2 stepHollowMotion
      { isDragging: state.isDragging
      , frameDuration: timing.duration
      , reduceMotion: input.reduceMotion
      }
      state.motion
    visual = runFn5 stepHollowVisual timing.duration input.labHoverTarget motion.isInteractionActive input.reduceMotion state.visual
  in
    { state: state { motion = motion, visual = visual, previousFrameTime = input.timestamp }
    , uniforms:
        { angle: motion.smoothAngle
        , cubeAngle: if input.reduceMotion then parkedCubeAngle else timing.seconds * 0.9
        , aspect: input.canvasWidth / input.canvasHeight
        , time: if input.reduceMotion then 0.0 else visual.seconds
        , labHover: visual.labHover
        , intro:
            if input.reduceMotion then 1.0
            else N.min 1.0 (timing.seconds / introSeconds)
        }
    }

dragValues :: HollowState -> HollowPointerEvent -> { angle :: Number, velocity :: Number }
dragValues state event =
  let
    width = N.max event.width 1.0
    elapsed = N.max (event.now - state.previousPointerTime) 1.0
  in
    { angle: state.dragStartAngle + ((event.x - state.dragStartX) / width) * fullTurn
    , velocity: (((event.x - state.previousPointerX) / width) * fullTurn) / elapsed
    }

applyPointer :: Fn2 HollowState HollowPointerEvent HollowState
applyPointer = mkFn2 \state event -> case event.kind of
  Down ->
    state
      { motion = state.motion
          { angularVelocity = 0.0
          , isSnapping = false
          , isInteractionActive = true
          }
      , isDragging = true
      , dragStartX = event.x
      , dragStartAngle = state.motion.targetAngle
      , previousPointerX = event.x
      , previousPointerTime = event.now
      }
  Move ->
    if not state.isDragging then state
    else
      let
        values = dragValues state event
      in
        state
          { motion = state.motion
              { targetAngle = values.angle
              , angularVelocity = values.velocity
              , isSnapping = false
              , isInteractionActive = true
              }
          , previousPointerX = event.x
          , previousPointerTime = event.now
          }
  Up ->
    let
      -- `<` dan bukan `>`: Iris menurunkan `a > b` jadi `!(a <= b)`, yang bernilai true
      -- untuk NaN, padahal `a > b` di JavaScript false.
      isStale = staleReleaseMilliseconds < event.now - state.previousPointerTime
    in
      state
        { motion = state.motion
            { angularVelocity = if isStale then 0.0 else state.motion.angularVelocity
            , isInteractionActive = true
            }
        , isDragging = false
        }

isSameUniforms :: Fn2 HollowUniforms HollowUniforms Boolean
isSameUniforms = mkFn2 \left right ->
  left.angle == right.angle
    && left.cubeAngle == right.cubeAngle
    && left.aspect == right.aspect
    && left.time == right.time
    && left.labHover == right.labHover
    && left.intro == right.intro

rasterLayout :: Fn2 { width :: Number, height :: Number } Number RasterLayout
rasterLayout = mkFn2 \size devicePixelRatio ->
  let
    ratio = N.min maximumPixelRatio (N.max minimumPixelRatio devicePixelRatio)
  in
    { canvasWidth: N.max 1.0 (roundHalfEven (size.width * ratio))
    , canvasHeight: N.max 1.0 (roundHalfEven (size.height * ratio))
    }
