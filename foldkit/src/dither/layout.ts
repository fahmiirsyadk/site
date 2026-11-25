import { Option } from 'effect'

export type Ink = Readonly<{ red: number; green: number; blue: number }>

export type RasterBox = Readonly<{
  width: number
  height: number
  devicePixelRatio: number
  sourceWidth: number
  sourceHeight: number
}>

export type DitherLayout = Readonly<{
  canvasWidth: number
  canvasHeight: number
  cssWidth: number
  cssHeight: number
  textureCoordinates: ReadonlyArray<number>
}>

export type VerticalSpan = Readonly<{ top: number; bottom: number }>

export const fallbackInk: Ink = { red: 1, green: 75 / 255, blue: 38 / 255 }

const frameIntervalMilliseconds = 50

const revealDurationMilliseconds = 900

export const quadVertices: ReadonlyArray<number> = [-1, -1, 1, -1, -1, 1, 1, 1]

export const bayerMatrix: ReadonlyArray<number> = [
  0, 192, 48, 240, 128, 64, 176, 112, 32, 224, 16, 208, 160, 96, 144, 80,
]

const channelAt = (hex: string, start: number): number =>
  parseInt(hex.slice(start, start + 2), 16) / 255

export const parseInk = (value: string): Option.Option<Ink> => {
  const trimmed = value.trim()
  const digits = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed
  const expanded =
    digits.length === 3
      ? [...digits].map(digit => digit + digit).join('')
      : digits
  if (!/^[0-9a-f]{6}$/i.test(expanded)) {
    return Option.none()
  }
  return Option.some({
    red: channelAt(expanded, 0),
    green: channelAt(expanded, 2),
    blue: channelAt(expanded, 4),
  })
}

export const inkFromProperty = (value: string): Ink =>
  Option.getOrElse(parseInk(value), () => fallbackInk)

const roundHalfEven = (value: number): number => {
  const floor = Math.floor(value)
  const fraction = value - floor
  if (fraction < 0.5) {
    return floor
  }
  if (fraction > 0.5) {
    return floor + 1
  }
  return floor % 2 === 0 ? floor : floor + 1
}

export const ditherLayout = (box: RasterBox): DitherLayout => {
  const ratio = Math.min(2, Math.max(1, box.devicePixelRatio))
  const canvasWidth = Math.max(1, roundHalfEven(box.width * ratio))
  const canvasHeight = Math.max(1, roundHalfEven(box.height * ratio))
  const sourceRatio = box.sourceWidth / box.sourceHeight
  const canvasRatio = canvasWidth / canvasHeight
  const overflowsWidth = sourceRatio > canvasRatio
  const scale = overflowsWidth
    ? canvasRatio / sourceRatio
    : sourceRatio / canvasRatio
  const left = overflowsWidth ? (1 - scale) / 2 : 0
  const bottom = overflowsWidth ? 0 : (1 - scale) / 2
  return {
    canvasWidth,
    canvasHeight,
    cssWidth: roundHalfEven(box.width),
    cssHeight: roundHalfEven(box.height),
    textureCoordinates: [
      left,
      bottom,
      1 - left,
      bottom,
      left,
      1 - bottom,
      1 - left,
      1 - bottom,
    ],
  }
}

export const shouldDrawFrame = (
  reduceMotion: boolean,
  timestamp: number,
  previousTimestamp: number,
): boolean =>
  reduceMotion || timestamp - previousTimestamp >= frameIntervalMilliseconds

export type RevealState = Readonly<{
  uploaded: boolean
  revealStart: Option.Option<number>
}>

export const revealProgress = (
  reveal: RevealState,
  reduceMotion: boolean,
  timestamp: number,
): number => {
  if (!reveal.uploaded) {
    return 0
  }
  if (reduceMotion) {
    return 1
  }
  return Option.match(reveal.revealStart, {
    onNone: () => 0,
    onSome: started =>
      Math.min(1, (timestamp - started) / revealDurationMilliseconds),
  })
}

export const isWithinReach = (
  container: VerticalSpan,
  target: VerticalSpan,
): boolean => {
  const height = container.bottom - container.top
  return (
    target.bottom > container.top - height &&
    target.top < container.bottom + height
  )
}

export const isOnScreen = (
  container: VerticalSpan,
  target: VerticalSpan,
): boolean => target.bottom > container.top && target.top < container.bottom
