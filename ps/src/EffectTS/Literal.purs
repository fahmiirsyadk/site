-- | Union literal string bergaya `Schema.Literals(['light', 'dark'])` Effect: di runtime
-- | nilainya persis string labelnya (`"light"`), jadi `Literal ( light :: Unit, dark :: Unit )`
-- | di TypeScript menjadi `"light" | "dark"`.
-- |
-- | ```purescript
-- | type Theme = Literal ( light :: Unit, dark :: Unit )
-- | toggle :: Theme -> Theme
-- | toggle = caseLiteral
-- |   # onLiteral @"light" (\_ -> literal @"dark")
-- |   # onLiteral @"dark" (\_ -> literal @"light")
-- | ```
module EffectTS.Literal
  ( Literal
  , literal
  , onLiteral
  , caseLiteral
  ) where

import Data.Symbol (class IsSymbol, reflectSymbol)
import Data.Unit (Unit)
import Prim.Row as Row
import Type.Proxy (Proxy(..))

foreign import data Literal :: Row Type -> Type

foreign import literalImpl :: forall r. String -> Literal r

-- | Membuat nilai untuk satu label; labelnya harus ada di row (`Unit` sebagai isinya).
literal :: forall @l r' r. IsSymbol l => Row.Cons l Unit r' r => Literal r
literal = literalImpl (reflectSymbol (Proxy :: Proxy l))

foreign import onLiteralImpl :: forall rest r a. String -> (Unit -> a) -> (Literal rest -> a) -> Literal r -> a

foreign import caseLiteralImpl :: forall a. Literal () -> a

-- | Eliminator bertipe untuk satu label, pasangan `literal`. Bila nilai sama dengan label,
-- | `handler` dipanggil; bila tidak, nilai diteruskan ke `rest` untuk label sisanya.
-- | Rangkai dari `caseLiteral`; compiler memeriksa semua label tertangani.
onLiteral
  :: forall @l rest r a
   . IsSymbol l
  => Row.Cons l Unit rest r
  => (Unit -> a)
  -> (Literal rest -> a)
  -> Literal r
  -> a
onLiteral = onLiteralImpl (reflectSymbol (Proxy :: Proxy l))

-- | Dasar rantai `onLiteral`: tidak ada label tersisa, jadi tidak tercapai bila nilai
-- | cocok dengan tipenya (dilempar sebagai pengaman bila data luar membawa string asing).
caseLiteral :: forall a. Literal () -> a
caseLiteral = caseLiteralImpl
