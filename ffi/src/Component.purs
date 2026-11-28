module Site.Ffi.Component where

import Data.Nullable (Nullable)
import EffectTS (Eff)
import EffectTS.Schema (Schema)
import EffectTS.Stream (Stream)
import Site.Ffi.Head (HeadEntry)
import Site.Ffi.Html (Child, H)

foreign import data Component :: Type -> Type -> Type -> Type -> Type

foreign import data Command :: Type -> Type

foreign import data CommandDef :: Type -> Type -> Type

foreign import data Subscription :: Type -> Type

type Next model message events =
  { model :: model
  , commands :: Array (Command message)
  , events :: Array events
  }

type Current props model = { model :: model, props :: props }

type Spec props model message events =
  { name :: String
  , props :: Nullable (Schema props)
  , model :: Schema model
  , message :: Schema message
  , events :: Nullable (Schema events)
  , restore :: Nullable (model -> model)
  , init :: props -> Next model message events
  , update :: Current props model -> message -> Next model message events
  , subscriptions :: Nullable (Current props model -> Array (Subscription message))
  , head :: Nullable (Current props model -> Array HeadEntry)
  , view :: H message -> Current props model -> Child message
  }

foreign import component
  :: forall props model message events
   . Spec props model message events
  -> Component props model message events

foreign import child
  :: forall props model message events m
   . Component props model message events
  -> H m
  -> (events -> m)
  -> Child m

foreign import keyedChild
  :: forall props model message events m
   . Component props model message events
  -> H m
  -> String
  -> props
  -> (events -> m)
  -> Child m

foreign import command :: forall args m. String -> Schema args -> (args -> Eff () () m) -> CommandDef args m

foreign import plainCommand :: forall m. String -> Eff () () m -> CommandDef {} m

foreign import issue :: forall args m. CommandDef args m -> args -> Command m

foreign import issuePlain :: forall m. CommandDef {} m -> Command m

foreign import silent :: forall a m. Command a -> Command m

foreign import subscription :: forall m. String -> Stream () () m -> Subscription m
