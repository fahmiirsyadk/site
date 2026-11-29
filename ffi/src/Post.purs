module Site.Ffi.Post where

import Data.Function.Uncurried (Fn2)
import Data.Unit (Unit)
import EffectTS.Literal (Literal)
import EffectTS.Option (Option)
import EffectTS.Schema (Schema)

type Section = Literal ( thought :: Unit, lab :: Unit )

type Summary =
  { slug :: String
  , title :: String
  , section :: Section
  , date :: String
  , dateLabel :: String
  , tags :: Array String
  , excerpt :: Option String
  , banner :: Option String
  , ogTitle :: Option String
  , ogDescription :: Option String
  , ogImage :: Option String
  , toc :: Array { id :: String, label :: String, level :: Int }
  }

foreign import summarySchema :: Schema Summary

foreign import allSections :: Array Section

foreign import socialDirectory :: String

foreign import siteName :: String

foreign import parseDate :: String -> Number

foreign import sortedCopy :: forall a. Fn2 (Fn2 a a Number) (Array a) (Array a)
