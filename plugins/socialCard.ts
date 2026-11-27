import { siteName, socialCardHeight, socialCardWidth } from '../src/config.ts'
import { escapeMarkup } from '../src/markup.ts'
import { identifyFrames, runMagick } from './imageMagick.ts'
import type { SocialAsset } from './socialAsset.ts'
import { type CardField, SocialCardError } from './socialCardError.ts'

const GEOMETRY = `${socialCardWidth}x${socialCardHeight}`
const COVER_INK = [255, 75, 38] as const
const EDGE_FADE = 0.08

const BAYER_MATRIX: ReadonlyArray<ReadonlyArray<number>> = [
  [0, 192, 48, 240],
  [128, 64, 176, 112],
  [32, 224, 16, 208],
  [160, 96, 144, 80],
]

const MAX_LINE_LENGTH = 25
const MAX_LINES = 4
const MAX_TRUNCATED_LENGTH = 19
const LINE_HEIGHT = 108
const CENTRE_BASELINE = 360

const PLACEHOLDERS = ['{{TITLE_LINES}}', '{{COVER}}'] as const
const PLACEHOLDER_PATTERN = /\{\{(?:TITLE_LINES|COVER)\}\}/g

export const requirePlaceholders = (template: string): void => {
  if (!PLACEHOLDERS.every(placeholder => template.includes(placeholder))) {
    throw new Error('card.svg is missing a required placeholder')
  }
}

const clamp = (low: number, high: number, value: number): number =>
  Math.max(low, Math.min(high, value))

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = clamp(0, 1, (value - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

const edgeFade = (position: number): number =>
  smoothstep(0, EDGE_FADE, position) * smoothstep(0, EDGE_FADE, 1 - position)

const thresholdAt = (x: number, y: number): number =>
  clamp(0.001, 0.999, (BAYER_MATRIX[y % 4]?.[x % 4] ?? 0) / 255 - 0.1)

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
    const x = index % width
    const y = Math.floor(index / width)
    const edge = edgeFade(x / width) * edgeFade(y / height)
    const value = 1 + (luminance / 255 - 1) * edge
    const alpha = value >= thresholdAt(x, y) ? 0 : 255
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

const wrapWords = (words: ReadonlyArray<string>): ReadonlyArray<string> =>
  words.reduce<ReadonlyArray<string>>((lines, word) => {
    const current = lines.at(-1)
    if (current === undefined) {
      return [word]
    }
    const candidate = `${current} ${word}`
    return [...candidate].length > MAX_LINE_LENGTH
      ? [...lines, word]
      : [...lines.slice(0, -1), candidate]
  }, [])

const truncateLine = (line: string): string =>
  `${[...line].slice(0, MAX_TRUNCATED_LENGTH).join('').trimEnd()}…`

export const wrapTitle = (title: string): ReadonlyArray<string> => {
  const words = title.split(/\s+/).filter(word => word !== '')
  const lines = wrapWords(words.length === 0 ? [siteName] : words)
  return lines.length <= MAX_LINES
    ? lines
    : [
        ...lines.slice(0, MAX_LINES - 1),
        truncateLine(lines[MAX_LINES - 1] ?? ''),
      ]
}

const titleMarkup = (title: string): string => {
  const lines = wrapTitle(title)
  const firstBaseline = CENTRE_BASELINE - ((lines.length - 1) * LINE_HEIGHT) / 2
  return lines
    .map(
      (line, index) =>
        `<text x="600" y="${firstBaseline + index * LINE_HEIGHT}">${escapeMarkup(line)}</text>`,
    )
    .join('\n ')
}

export const cardSvg = (
  template: string,
  title: string,
  cover: string,
): string =>
  template.replace(PLACEHOLDER_PATTERN, placeholder =>
    placeholder === '{{COVER}}' ? cover : titleMarkup(title),
  )

const INVALID_IN_MARKUP =
  /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u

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
  const character = INVALID_IN_MARKUP.exec(title)?.[0]
  if (character !== undefined) {
    throw new SocialCardError(
      slug,
      'title',
      `contains U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}, which a card cannot draw`,
    )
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
