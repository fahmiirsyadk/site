import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const siteFonts = join(import.meta.dirname, 'social', 'fonts.conf')

const MAX_OUTPUT_BYTES = 64 * 1024 * 1024

export const runProgram = (
  program: string,
  args: ReadonlyArray<string>,
  input: Uint8Array = new Uint8Array(),
): Buffer =>
  execFileSync(program, args, {
    input,
    maxBuffer: MAX_OUTPUT_BYTES,
    stdio: 'pipe',
    env: { ...process.env, FONTCONFIG_FILE: siteFonts },
  })

export const runMagick = (
  args: ReadonlyArray<string>,
  input?: Uint8Array,
): Buffer => runProgram('magick', args, input)

export type Frame = Readonly<{
  format: string
  width: number
  height: number
}>

const FRAME_PATTERN = /^(\S+) (\d+) (\d+)$/

const parseFrame = (line: string): Frame | undefined => {
  const [, format, width, height] = FRAME_PATTERN.exec(line) ?? []
  return format === undefined
    ? undefined
    : {
        format: format.toLowerCase(),
        width: Number(width),
        height: Number(height),
      }
}

export const identifyFrames = (
  source: string,
  input?: Uint8Array,
): ReadonlyArray<Frame | undefined> =>
  runMagick(['identify', '-format', '%m %w %h\n', source], input)
    .toString('utf8')
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => parseFrame(line.trim()))
