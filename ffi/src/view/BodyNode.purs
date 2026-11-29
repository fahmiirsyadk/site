module Site.Ffi.BodyNode where

import Data.Unit (Unit)
import EffectTS.Literal (Literal)
import EffectTS.TaggedUnion (TaggedUnion)
import EffectUI.Html (Attr)

type BodyTags =
  ( a :: Unit
  , b :: Unit
  , blockquote :: Unit
  , br :: Unit
  , canvas :: Unit
  , code :: Unit
  , del :: Unit
  , div :: Unit
  , em :: Unit
  , figcaption :: Unit
  , figure :: Unit
  , h1 :: Unit
  , h2 :: Unit
  , h3 :: Unit
  , h4 :: Unit
  , h5 :: Unit
  , h6 :: Unit
  , hr :: Unit
  , i :: Unit
  , img :: Unit
  , kbd :: Unit
  , li :: Unit
  , ol :: Unit
  , p :: Unit
  , pre :: Unit
  , s :: Unit
  , section :: Unit
  , small :: Unit
  , span :: Unit
  , strong :: Unit
  , sub :: Unit
  , sup :: Unit
  , table :: Unit
  , tbody :: Unit
  , td :: Unit
  , tfoot :: Unit
  , th :: Unit
  , thead :: Unit
  , tr :: Unit
  , ul :: Unit
  )

type BodyTag = Literal BodyTags

type BodyElement = { tag :: BodyTag, attrs :: Array Attr, children :: Array BodyNode }

newtype BodyNode = BodyNode
  ( TaggedUnion
      ( "Text" :: { text :: String }
      , "Element" :: BodyElement
      )
  )
