-- | Fungsi murni artikel: path dan alt kartu sosial, urutan tanggal terbit, pilihan teks
-- | pertama yang terisi, serta reveal bertahap badan artikel.
-- |
-- | Dipakai dari TypeScript lewat `src/post.ts`. Tipe Schema (`Section`, `PostSummary`,
-- | `Post`, `PostReveal` Effect UI, dan sebagainya) tetap di TypeScript.
module Site.Post
  ( Section
  , Summary
  , PostReveal
  , socialCardPath
  , socialCardAlt
  , oldestFirst
  , newestFirst
  , oldestSorted
  , newestSorted
  , sortedCopy
  , firstPresent
  , visibleSlices
  , isRevealPending
  , revealNextSlice
  ) where

import Prelude

import Data.Array as Array
import Data.Function.Uncurried (Fn2, mkFn2, runFn2)
import Data.Maybe (Maybe(..), fromMaybe)
import Data.Unit (Unit)
import EffectTS.Literal (Literal)
import EffectTS.Option (Option, toMaybe)
import EffectTS.TaggedUnion (TaggedUnion, case_, on, tagged)

type Section = Literal ( thought :: Unit, lab :: Unit )

-- | Bentuk `PostSummary` Schema di TS (semua field dibawa, supaya daftar artikel bisa
-- | diteruskan tanpa kehilangan field).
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

-- | Runtime `{ _tag, ...fields }`, sama dengan `PostReveal` dari `defineTaggedUnion` di TS.
type PostReveal = TaggedUnion
  ( "Complete" :: {}
  , "Revealing" :: { shown :: Int }
  )

-- | Dari `src/config.ts` lewat FFI (lihat `Post.js`).
foreign import socialDirectory :: String

foreign import siteName :: String

-- | `Date.parse` dari FFI (`Post.ffi.ts`).
foreign import parseDate :: String -> Number

-- | Salinan terurut dengan `Array.prototype.sort` JS.
foreign import sortedCopy :: forall a. Fn2 (Fn2 a a Number) (Array a) (Array a)

socialCardPath :: { section :: String, slug :: String } -> String
socialCardPath post = socialDirectory <> "/" <> post.section <> "/" <> post.slug <> ".png"

socialCardAlt :: { title :: String } -> String
socialCardAlt post = post.title <> " — " <> siteName

publishedAt :: { date :: String } -> Number
publishedAt post = parseDate post.date

-- | Selisih tanggal biasa; tanggal tidak valid menghasilkan NaN, sama seperti JS.
oldestFirst :: Fn2 { date :: String } { date :: String } Number
oldestFirst = mkFn2 \left right -> publishedAt left - publishedAt right

newestFirst :: Fn2 { date :: String } { date :: String } Number
newestFirst = mkFn2 \left right -> publishedAt right - publishedAt left

-- | Salinan yang terurut dari yang paling lama terbit.
oldestSorted :: Array Summary -> Array Summary
oldestSorted =
  runFn2 sortedCopy (mkFn2 \left right -> runFn2 oldestFirst { date: left.date } { date: right.date })

-- | Salinan yang terurut dari yang paling baru terbit.
newestSorted :: Array Summary -> Array Summary
newestSorted =
  runFn2 sortedCopy (mkFn2 \left right -> runFn2 newestFirst { date: left.date } { date: right.date })

-- | Nilai `Some` pertama yang tidak kosong, atau `fallback`. `Some ""` ikut dilewati.
firstPresent :: Fn2 (Array (Option String)) String String
firstPresent = mkFn2 \candidates fallback ->
  fromMaybe fallback (Array.findMap presentValue candidates)
  where
  presentValue candidate = case toMaybe candidate of
    Just value | value /= "" -> Just value
    _ -> Nothing

complete :: PostReveal
complete = tagged @"Complete" {}

revealing :: Int -> PostReveal
revealing shown = tagged @"Revealing" { shown }

-- | Sama dengan `slices.slice(0, shown)` di JS: `shown` negatif dihitung dari belakang.
sliceHead :: forall a. Int -> Array a -> Array a
sliceHead shown slices =
  Array.take (if shown < 0 then max 0 (Array.length slices + shown) else shown) slices

visibleSlices :: forall a. Fn2 PostReveal (Array a) (Array a)
visibleSlices = mkFn2 \reveal slices ->
  ( case_
      # on @"Complete" (\_ -> slices)
      # on @"Revealing" (\{ shown } -> sliceHead shown slices)
  ) reveal

isRevealPending :: forall a. Fn2 PostReveal (Array a) Boolean
isRevealPending = mkFn2 \reveal slices ->
  ( case_
      # on @"Complete" (\_ -> false)
      # on @"Revealing" (\{ shown } -> shown < Array.length slices)
  ) reveal

revealNextSlice :: forall a. Fn2 PostReveal (Array a) PostReveal
revealNextSlice = mkFn2 \reveal slices ->
  ( case_
      # on @"Complete" (\_ -> complete)
      # on @"Revealing" \{ shown } ->
          if shown + 1 < Array.length slices then revealing (shown + 1) else complete
  ) reveal
