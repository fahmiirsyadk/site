import { Option } from 'effect'

export type Ink = Readonly<{ red: number; green: number; blue: number }>

export type DitherBox = Readonly<{
  width: number
  height: number
  devicePixelRatio: number
}>

export type DitherGrid = Readonly<{
  columns: number
  rows: number
  cssWidth: number
  cssHeight: number
}>

export type SourceSize = Readonly<{ width: number; height: number }>

export type Crop = Readonly<{
  x: number
  y: number
  width: number
  height: number
}>

export const fallbackInk: Ink = { red: 1, green: 75 / 255, blue: 38 / 255 }

const revealDurationMilliseconds = 900

const frameIntervalMilliseconds = 50

const minimumPixelRatio = 1

const maximumPixelRatio = 2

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

export const ditherGrid = (box: DitherBox): DitherGrid => {
  const ratio = Math.min(
    maximumPixelRatio,
    Math.max(minimumPixelRatio, box.devicePixelRatio),
  )
  return {
    columns: Math.max(1, Math.round(box.width * ratio)),
    rows: Math.max(1, Math.round(box.height * ratio)),
    cssWidth: Math.round(box.width),
    cssHeight: Math.round(box.height),
  }
}

export const isSameGrid = (left: DitherGrid, right: DitherGrid): boolean =>
  left.columns === right.columns &&
  left.rows === right.rows &&
  left.cssWidth === right.cssWidth

export const coverCrop = (source: SourceSize, grid: DitherGrid): Crop => {
  const scale = Math.min(source.width / grid.columns, source.height / grid.rows)
  const width = grid.columns * scale
  const height = grid.rows * scale
  return {
    x: (source.width - width) / 2,
    y: (source.height - height) / 2,
    width,
    height,
  }
}

export const revealProgress = (
  maybeStarted: Option.Option<number>,
  timestamp: number,
): number =>
  Option.match(maybeStarted, {
    onNone: () => 0,
    onSome: started =>
      Math.min(
        1,
        Math.max(0, timestamp - started) / revealDurationMilliseconds,
      ),
  })

export const shouldDrawFrame = (
  reduceMotion: boolean,
  timestamp: number,
  previousTimestamp: number,
): boolean =>
  reduceMotion || timestamp - previousTimestamp >= frameIntervalMilliseconds
