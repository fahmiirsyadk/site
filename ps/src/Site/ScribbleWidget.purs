module Site.ScribbleWidget
  ( Path
  , scribbleKey
  , scribblePathKey
  , findPathImpl
  , setPathData
  , pathLengthOf
  , revealPath
  , animatePath
  , randomBelow
  , attachScribble
  ) where

import Prelude

import Data.Foldable (for_)
import Data.Function.Uncurried (runFn2)
import Data.Int (toNumber)
import Data.Maybe (Maybe(..))
import Data.Nullable (Nullable, toMaybe)
import Data.Number.Format (toString)
import Effect (Effect)
import Effect.Class (liftEffect)
import Effect.Ref as Ref
import EffectTS (Eff, callback, forever)
import EffectTS.Option (Option, none, some)
import EffectTS.Scope (Scoped, forkScoped)
import Site.AppCommand (reducedMotionQuery)
import Site.Browser (matchesMedia)
import Site.Dom (Element, waitForIdle)
import Site.Scribble.Plan (ScribbleKeyframe, scribbleCycleMilliseconds, scribbleEasing, scribbleKeyframes, scribbleVariantCount, scribblePathAt, selectScribble)

foreign import data Path :: Type

scribbleKey :: String
scribbleKey = "random-scribble"

scribblePathKey :: String
scribblePathKey = "random-scribble-path"

foreign import findPathImpl :: String -> Element -> Effect (Nullable Path)

foreign import setPathData :: String -> Path -> Effect Unit

foreign import pathLengthOf :: Path -> Effect Number

foreign import revealPath :: String -> String -> Path -> Effect Unit

foreign import animatePath :: Path -> Array ScribbleKeyframe -> Number -> String -> Effect Unit -> Effect (Effect Unit)

foreign import randomBelow :: Int -> Effect Int

stageVariant :: Path -> Ref.Ref (Option Number) -> Boolean -> Effect Number
stageVariant path previousRef reduceMotion = do
  candidate <- randomBelow scribbleVariantCount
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
