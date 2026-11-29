module Site.ScribbleWidget
  ( scribbleKey
  , scribblePathKey
  , attachScribble
  ) where

import Prelude

import Data.Foldable (for_)
import Data.Function.Uncurried (runFn2)
import Data.Int (toNumber)
import Data.Nullable (toMaybe)
import Data.Number.Format (toString)
import Effect (Effect)
import Effect.Class (liftEffect)
import Effect.Ref as Ref
import EffectTS (Eff, callback, forever)
import EffectTS.Option (Option, none, some)
import EffectTS.Scope (Scoped, forkScoped)
import Effect.Random (randomInt)
import Site.Config (reducedMotionQuery)
import Site.Ffi.Browser (matchesMedia)
import Site.Dom (waitForIdle)
import Web.DOM.Element (Element)
import Site.Scribble.Plan (scribbleCycleMilliseconds, scribbleEasing, scribbleKeyframes, scribbleVariantCount, scribblePathAt, selectScribble)
import Site.Ffi.ScribbleWidget (Path, animatePath, findPathImpl, pathLengthOf, revealPath, setPathData)

scribbleKey :: String
scribbleKey = "random-scribble"

scribblePathKey :: String
scribblePathKey = "random-scribble-path"

stageVariant :: Path -> Ref.Ref (Option Number) -> Boolean -> Effect Number
stageVariant path previousRef reduceMotion = do
  candidate <- randomInt 0 (scribbleVariantCount - 1)
  previous <- Ref.read previousRef
  let index = runFn2 selectScribble previous (toNumber candidate)
  Ref.write (some index) previousRef
  setPathData (scribblePathAt index) path
  pathLength <- pathLengthOf path
  let dash = toString pathLength
  revealPath dash (if reduceMotion then "0" else dash) path
  pure pathLength

playCycle :: Path -> Number -> Eff () () Unit
playCycle path pathLength = callback \resume ->
  animatePath path (scribbleKeyframes pathLength) scribbleCycleMilliseconds scribbleEasing (resume unit)

cycleOnce :: Path -> Ref.Ref (Option Number) -> Eff () () Unit
cycleOnce path previousRef = do
  pathLength <- liftEffect (stageVariant path previousRef false)
  playCycle path pathLength

attachScribble :: Element -> Eff () (Scoped ()) Unit
attachScribble element = do
  maybePath <- toMaybe <$> liftEffect (findPathImpl ("[data-" <> scribblePathKey <> "]") element)
  for_ maybePath \path -> do
    waitForIdle
    reduceMotion <- liftEffect (matchesMedia reducedMotionQuery)
    previousRef <- liftEffect (Ref.new none)
    if reduceMotion
      then liftEffect (void (stageVariant path previousRef true))
      else forkScoped (forever (cycleOnce path previousRef))
