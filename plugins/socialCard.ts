import { identifyFrames, runMagick } from './imageMagick.ts'
import type { SocialAsset } from './socialAsset.ts'

import { socialCardHeight, socialCardWidth } from '#ps/Site.Ffi.SocialCard'
import {
  cardSvg,
  ditherAlpha,
  hasPlaceholders,
  undrawableProblem,
} from '#ps/Site.SocialCard'

export type CardField = 'title' | 'banner' | 'ogImage' | 'card'

export class SocialCardError extends Error {
  override readonly name = 'SocialCardError'

  constructor(
    readonly slug: string,
    readonly field: CardField,
    readonly problem: string,
    options?: ErrorOptions,
  ) {
    super(`${slug}: ${field} ${problem}`, options)
  }
}

const GEOMETRY = `${socialCardWidth}x${socialCardHeight}`
const COVER_INK = [255, 75, 38] as const

export const requirePlaceholders = (template: string): void => {
  if (!hasPlaceholders(template)) {
    throw new Error('card.svg is missing a required placeholder')
  }
}

export const ditherRgba = (
  width: number,
  height: number,
  gray: Uint8Array,
): Uint8Array => {
  if (gray.length !== width * height) {
    throw new Error(`dithered cover had unexpected size: ${gray.length}`)
  }
  const rgba = new Uint8Array(gray.length * 4)
  gray.forEach((luminance, index) => {
    const alpha = ditherAlpha(
      width,
      height,
      index % width,
      Math.floor(index / width),
      luminance,
    )
    rgba.set([...COVER_INK, alpha], index * 4)
  })
  return rgba
}

const coverSource = (cover: SocialAsset | undefined): ReadonlyArray<string> =>
  cover?.kind === 'image' && !cover.isAnimated
    ? [
        cover.file,
        '-resize',
        `${GEOMETRY}^`,
        '-gravity',
        'center',
        '-extent',
        GEOMETRY,
      ]
    : ['-size', GEOMETRY, 'radial-gradient:black-white']

const coverMarkup = (cover: SocialAsset | undefined): string => {
  const gray = runMagick([
    ...coverSource(cover),
    '-colorspace',
    'Gray',
    '-depth',
    '8',
    'gray:-',
  ])
  const png = runMagick(
    ['-size', GEOMETRY, '-depth', '8', 'rgba:-', 'png:-'],
    ditherRgba(socialCardWidth, socialCardHeight, gray),
  )
  return `<image x="0" y="0" width="${socialCardWidth}" height="${socialCardHeight}" preserveAspectRatio="xMidYMid slice" href="data:image/png;base64,${png.toString('base64')}" />`
}

const within = <A>(
  slug: string,
  field: CardField,
  problem: string,
  run: () => A,
): A => {
  try {
    return run()
  } catch (cause) {
    throw new SocialCardError(slug, field, problem, { cause })
  }
}

const requireDrawableTitle = (slug: string, title: string): void => {
  const problem = undrawableProblem(title)
  if (problem !== null) {
    throw new SocialCardError(slug, 'title', problem)
  }
}

export const renderCard = (
  template: string,
  slug: string,
  title: string,
  cover: SocialAsset | undefined,
): Buffer => {
  requireDrawableTitle(slug, title)
  const coverField = cover?.kind === 'image' ? 'banner' : 'card'
  const svg = cardSvg(
    template,
    title,
    within(slug, coverField, 'could not be turned into the card cover', () =>
      coverMarkup(cover),
    ),
  )
  const png = within(slug, 'card', 'could not be rendered', () =>
    runMagick(
      [
        '-background',
        'none',
        'svg:-',
        '-resize',
        `${GEOMETRY}!`,
        '-depth',
        '8',
        '-strip',
        '-define',
        'png:exclude-chunk=date,time',
        'png:-',
      ],
      Buffer.from(svg, 'utf8'),
    ),
  )
  const [frame] = identifyFrames('-', png)
  if (
    frame?.format !== 'png' ||
    frame.width !== socialCardWidth ||
    frame.height !== socialCardHeight
  ) {
    throw new SocialCardError(
      slug,
      'card',
      'was rendered with an unexpected type or dimensions',
    )
  }
  return png
}
