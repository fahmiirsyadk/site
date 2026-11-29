module Site.Ffi.Post where

import Data.Function.Uncurried (Fn2)
import Data.Unit (Unit)
import EffectTS.Literal (Literal)
import EffectTS.Option (Option)
import Site.Ffi.BodyNode (BodyNode)

type Section = Literal ( thought :: Unit, lab :: Unit )

type TocEntry = { id :: String, label :: String, level :: Int }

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
  , toc :: Array TocEntry
  }

type Post =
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
  , toc :: Array TocEntry
  , slices :: Array (Array BodyNode)
  }

foreign import parseDate :: String -> Number

foreign import sortedCopy :: forall a. Fn2 (Fn2 a a Number) (Array a) (Array a)
