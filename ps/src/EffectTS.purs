-- | Binding tipis PureScript -> Effect-TS (paket `effect` v4).
-- |
-- | `Eff err req a` adalah objek `Effect<a, E, R>` asli di runtime.
-- | - `err` : row error bertipe. Label = nilai `_tag`, tipe = field error.
-- | - `req` : row service yang dibutuhkan. Label = key string `Context.Service`.
-- |
-- | Semua fungsi memakai row terbuka (`| e`, `| r`) sehingga do-notation
-- | biasa otomatis "menggabungkan" error & dependensi, seperti union di TS.
module EffectTS
  ( Eff
  , succeed
  , fail
  , die
  , catchTag
  , catchAll
  , orDie
  , Key
  , key
  , service
  , Layer
  , layerSucceed
  , provide
  , Schedule
  , exponential
  , spaced
  , retry
  , Promise
  , tryPromise
  , sleep
  , log
  , forEachPar
  , runMain
  ) where

import Prelude

import Data.Symbol (class IsSymbol, reflectSymbol)
import Effect (Effect)
import Effect.Class (class MonadEffect)
import Prim.Row as Row
import Type.Proxy (Proxy(..))

--------------------------------------------------------------------------------
-- Tipe inti + instance Monad

foreign import data Eff :: Row Type -> Row Type -> Type -> Type

foreign import succeed :: forall e r a. a -> Eff e r a
foreign import mapImpl :: forall e r a b. (a -> b) -> Eff e r a -> Eff e r b
foreign import flatMapImpl :: forall e r a b. Eff e r a -> (a -> Eff e r b) -> Eff e r b
foreign import liftEffectImpl :: forall e r a. Effect a -> Eff e r a

instance Functor (Eff e r) where
  map = mapImpl

instance Apply (Eff e r) where
  apply = ap

instance Applicative (Eff e r) where
  pure = succeed

instance Bind (Eff e r) where
  bind = flatMapImpl

instance Monad (Eff e r)

instance MonadEffect (Eff e r) where
  liftEffect = liftEffectImpl

--------------------------------------------------------------------------------
-- Error bertipe (runtime: `{ _tag: "<label>", ...fields }`)

foreign import failImpl :: forall fields e r a. String -> Record fields -> Eff e r a

-- | `fail @"UserNotFound" { userId: 1 }`
fail
  :: forall @tag fields e' e r a
   . IsSymbol tag
  => Row.Cons tag (Record fields) e' e
  => Record fields
  -> Eff e r a
fail = failImpl (reflectSymbol (Proxy :: Proxy tag))

foreign import catchTagImpl
  :: forall fields e e' r a. String -> (Record fields -> Eff e' r a) -> Eff e r a -> Eff e' r a

-- | Menangani satu error berdasarkan `_tag`, dan menghapus label itu dari row.
catchTag
  :: forall @tag fields e e' r a
   . IsSymbol tag
  => Row.Cons tag (Record fields) e' e
  => (Record fields -> Eff e' r a)
  -> Eff e r a
  -> Eff e' r a
catchTag = catchTagImpl (reflectSymbol (Proxy :: Proxy tag))

foreign import catchAllImpl :: forall e e' r a. (String -> Eff e' r a) -> Eff e r a -> Eff e' r a

-- | Menangani semua error (handler menerima `_tag`-nya).
catchAll :: forall e e' r a. (String -> Eff e' r a) -> Eff e r a -> Eff e' r a
catchAll = catchAllImpl

-- | Error tak terduga (defect), tidak masuk row error.
foreign import die :: forall e r a. String -> Eff e r a

-- | Ubah semua error bertipe menjadi defect.
foreign import orDie :: forall e r a. Eff e r a -> Eff () r a

--------------------------------------------------------------------------------
-- Service / dependency injection (Context.Service + Layer)

foreign import data Key :: Symbol -> Type -> Type
foreign import keyImpl :: forall label shape. String -> Key label shape

-- | `userRepo = key @"UserRepo" :: Key "UserRepo" UserRepo`
key :: forall @label shape. IsSymbol label => Key label shape
key = keyImpl (reflectSymbol (Proxy :: Proxy label))

foreign import serviceImpl :: forall label shape e r. Key label shape -> Eff e r shape

-- | Ambil service; menambahkan `label :: shape` ke row requirement.
service
  :: forall label shape r' r e
   . Row.Cons label shape r' r
  => Key label shape
  -> Eff e r shape
service = serviceImpl

foreign import data Layer :: Symbol -> Type -> Type
foreign import layerSucceed :: forall label shape. Key label shape -> shape -> Layer label shape

foreign import provideImpl :: forall label shape e r r' a. Layer label shape -> Eff e r' a -> Eff e r a

-- | Menyediakan service; menghapus label dari row requirement.
provide
  :: forall label shape e r r' a
   . Row.Cons label shape r r'
  => Layer label shape
  -> Eff e r' a
  -> Eff e r a
provide = provideImpl

--------------------------------------------------------------------------------
-- Retry & scheduling

foreign import data Schedule :: Type
foreign import exponential :: Number -> Schedule -- base dalam milidetik
foreign import spaced :: Number -> Schedule

-- | `retry schedule maxTimes eff`
foreign import retry :: forall e r a. Schedule -> Int -> Eff e r a -> Eff e r a

--------------------------------------------------------------------------------
-- Interop & utilitas

foreign import data Promise :: Type -> Type

foreign import tryPromiseImpl
  :: forall fields e r a. String -> (String -> Record fields) -> Effect (Promise a) -> Eff e r a

-- | Bungkus Promise JS; penolakan diubah menjadi error bertipe `tag`.
tryPromise
  :: forall @tag fields e' e r a
   . IsSymbol tag
  => Row.Cons tag (Record fields) e' e
  => (String -> Record fields)
  -> Effect (Promise a)
  -> Eff e r a
tryPromise = tryPromiseImpl (reflectSymbol (Proxy :: Proxy tag))

foreign import sleep :: forall e r. Number -> Eff e r Unit
foreign import log :: forall e r. String -> Eff e r Unit

-- | Jalankan secara paralel (fiber), seperti `Effect.forEach(..., { concurrency: "unbounded" })`.
foreign import forEachPar :: forall e r a b. Array a -> (a -> Eff e r b) -> Eff e r (Array b)

-- | Hanya program yang semua error & dependensinya sudah ditangani bisa dijalankan.
foreign import runMain :: Eff () () Unit -> Effect Unit
