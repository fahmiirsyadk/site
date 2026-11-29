module Site.View.Section
  ( sectionView
  ) where

import Prelude

import Data.Array as Array
import EffectTS.Literal (literalLabel)
import EffectUI.Html (children, class_, element, key, node, text)
import EffectUI.Html (Builder, H)
import Site.Ffi.Post (Section, Summary)
import Site.Ffi.Route (Route, postRoute)
import Site.View.Link (internalLink)

postPreview :: forall m. H m -> (Route -> m) -> Summary -> Builder m
postPreview h navigate post =
  element "div" h
    # key post.slug
    # class_ "flex w-full items-center gap-3 py-2 text-[12px] leading-[1.7]"
    # children
        [ node
            ( internalLink h navigate (postRoute post.section post.slug)
                # class_ "shrink-0 font-instrument text-[16px] leading-[1.3] text-ink no-underline hover:text-coral dark:text-neutral-200 dark:hover:text-coral-bright"
                # children [ text post.title ]
            )
        , node (element "span" h # class_ "min-h-px min-w-6 flex-1 border-b border-neutral-300 dark:border-neutral-600")
        , node
            ( element "span" h
                # class_ "shrink-0 whitespace-nowrap text-right text-neutral-600 dark:text-neutral-400"
                # children [ text post.dateLabel ]
            )
        ]

sectionView :: forall m. H m -> (Route -> m) -> Section -> Array Summary -> Builder m
sectionView h navigate section posts =
  element "div" h
    # class_ "space-y-6"
    # children
        [ node
            ( element "h1" h
                # class_ "reveal-step reveal-step-2 text-[12px] font-semibold leading-[1.7] text-ink dark:text-neutral-100"
                # children [ text (literalLabel section) ]
            )
        , node
            if Array.null posts then
              element "p" h
                # class_ "reveal-step reveal-step-3 text-[12px] text-neutral-600 dark:text-neutral-400"
                # children [ text "Nothing here yet." ]
            else
              element "div" h
                # class_ "reveal-step reveal-step-3 flex w-full flex-col"
                # children (map (node <<< postPreview h navigate) posts)
        ]
