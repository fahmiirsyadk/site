import { existsSync, realpathSync, statSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'

import { socialDirectory } from '../src/config.ts'
import { identifyFrames, runProgram } from './imageMagick.ts'
import { SocialCardError } from './socialCardError.ts'

export type AssetField = 'banner' | 'ogImage'

type Describe = (problem: string, cause?: unknown) => Error

export type LocalImage = Readonly<{
  kind: 'image'
  path: string
  file: string
  width: number
  height: number
  mime: string
  isAnimated: boolean
}>

export type SocialAsset =
  | LocalImage
  | Readonly<{ kind: 'video'; path: string }>
  | Readonly<{ kind: 'remote'; path: string }>

const IMAGE_FORMATS: ReadonlyMap<string, string> = new Map([
  ['png', 'png'],
  ['jpg', 'jpeg'],
  ['jpeg', 'jpeg'],
  ['gif', 'gif'],
  ['webp', 'webp'],
  ['avif', 'avif'],
])

const isHttp = (value: string): boolean => /^https?:\/\//i.test(value)

const isVideoPath = (value: string): boolean =>
  /^[^?#]*\.mp4(?:[?#]|$)/i.test(value)

const isWithin = (parent: string, child: string): boolean =>
  child === parent || child.startsWith(`${parent}${sep}`)

const resolveFile = (
  staticDirectory: string,
  path: string,
  describe: Describe,
): string => {
  const root = resolve(staticDirectory)
  const file = resolve(root, path.slice(1))
  if (!isWithin(root, file)) {
    throw describe(`escapes the static assets root: ${path}`)
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    throw describe(`does not exist: ${path}`)
  }
  const realFile = realpathSync(file)
  if (!isWithin(realpathSync(root), realFile)) {
    throw describe(`escapes the static assets root through a symlink: ${path}`)
  }
  return realFile
}

const attempt = <A>(describe: Describe, problem: string, run: () => A): A => {
  try {
    return run()
  } catch (cause) {
    throw describe(problem, cause)
  }
}

const resolveVideo = (
  path: string,
  file: string,
  field: AssetField,
  describe: Describe,
): SocialAsset => {
  if (field === 'ogImage') {
    throw describe(`cannot be an mp4 social image: ${path}`)
  }
  const mime = attempt(describe, `cannot be read: ${path}`, () =>
    runProgram('file', ['--brief', '--mime-type', file]),
  )
    .toString('utf8')
    .trim()
  if (!mime.startsWith('video/mp4')) {
    throw describe(`is named mp4 but has type ${mime}`)
  }
  return { kind: 'video', path }
}

const resolveImage = (
  path: string,
  file: string,
  extension: string,
  field: AssetField,
  describe: Describe,
): SocialAsset => {
  const format = IMAGE_FORMATS.get(extension)
  if (format === undefined) {
    throw describe(`has an unsupported type: ${path}`)
  }
  const frames = attempt(describe, `cannot be read as an image: ${path}`, () =>
    identifyFrames(file),
  )
  const [frame] = frames
  if (
    frame === undefined ||
    frame.format !== format ||
    frame.width < 1 ||
    frame.height < 1
  ) {
    throw describe(`has invalid type or dimensions: ${path}`)
  }
  if (field === 'ogImage' && frames.length > 1) {
    throw describe(`must be a still image; ${path} has ${frames.length} frames`)
  }
  return {
    kind: 'image',
    path,
    file,
    width: frame.width,
    height: frame.height,
    mime: `image/${format}`,
    isAnimated: frames.length > 1,
  }
}

export const resolveSocialAsset = (
  staticDirectory: string,
  slug: string,
  field: AssetField,
  path: string,
): SocialAsset | undefined => {
  const describe: Describe = (problem, cause) =>
    new SocialCardError(slug, field, problem, { cause })
  if (path === '') {
    return undefined
  }
  if (isHttp(path)) {
    if (field === 'ogImage' && isVideoPath(path)) {
      throw describe('cannot reference an mp4 social image')
    }
    return { kind: 'remote', path }
  }
  if (!path.startsWith('/assets/') || /[?#]/.test(path)) {
    throw describe('must be a local /assets/ path or an https URL')
  }
  if (path.startsWith(`${socialDirectory}/`)) {
    throw describe(
      `cannot be under ${socialDirectory}/, which is never published`,
    )
  }
  const file = resolveFile(staticDirectory, path, describe)
  const extension = extname(file).slice(1).toLowerCase()
  return extension === 'mp4'
    ? resolveVideo(path, file, field, describe)
    : resolveImage(path, file, extension, field, describe)
}
