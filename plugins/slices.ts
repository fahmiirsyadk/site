import { Array } from 'effect'

import { postOpeningSliceBlocks, postSliceBlocks } from '../src/config.ts'

type BlockScan<Token> = Readonly<{
  closed: ReadonlyArray<ReadonlyArray<Token>>
  open: ReadonlyArray<Token>
  depth: number
}>

type BlockToken = Readonly<{ nesting: number }>

export const topLevelBlocks = <Token extends BlockToken>(
  tokens: ReadonlyArray<Token>,
): ReadonlyArray<ReadonlyArray<Token>> => {
  const scan = tokens.reduce<BlockScan<Token>>(
    (state, token) => {
      const open = [...state.open, token]
      const depth = state.depth + token.nesting
      return depth === 0
        ? { closed: [...state.closed, open], open: [], depth }
        : { closed: state.closed, open, depth }
    },
    { closed: [], open: [], depth: 0 },
  )
  return Array.isReadonlyArrayNonEmpty(scan.open)
    ? [...scan.closed, scan.open]
    : scan.closed
}

export const sliceBlocks = <Block>(
  blocks: ReadonlyArray<Block>,
): ReadonlyArray<ReadonlyArray<Block>> => {
  const opening = blocks.slice(0, postOpeningSliceBlocks)
  const remainder = blocks.slice(postOpeningSliceBlocks)
  return Array.isReadonlyArrayNonEmpty(opening)
    ? [opening, ...Array.chunksOf(remainder, postSliceBlocks)]
    : []
}
