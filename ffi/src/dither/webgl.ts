import { Data, Effect, Option, type Scope } from 'effect'

import { imageShaders } from './shaders'

import { type DitherGrid, type Ink } from '#ps/Site.Ffi.DitherRoot'

export type DitherUnavailableReason =
  | 'NoContext'
  | 'ShaderFailed'
  | 'ProgramFailed'
  | 'ResourceFailed'

export class DitherUnavailable extends Data.TaggedError('DitherUnavailable')<{
  readonly reason: DitherUnavailableReason
}> {}

export type DitherFrame = Readonly<{
  grid: DitherGrid
  texture: WebGLTexture
  time: number
  reveal: number
  ink: Ink
}>

export type DitherRenderer = Readonly<{
  isLost: () => boolean
  createTexture: () => WebGLTexture | null
  deleteTexture: (texture: WebGLTexture) => () => void
  upload: (texture: WebGLTexture) => (bitmap: ImageBitmap) => () => void
  draw: (target: CanvasRenderingContext2D) => (frame: DitherFrame) => () => void
}>

const contextAttributes: WebGLContextAttributes = {
  alpha: true,
  antialias: false,
  depth: false,
}

const requireSome = <A>(
  maybeValue: Option.Option<A>,
  reason: DitherUnavailableReason,
): Effect.Effect<A, DitherUnavailable> =>
  Option.match(maybeValue, {
    onNone: () => Effect.fail(new DitherUnavailable({ reason })),
    onSome: value => Effect.succeed(value),
  })

const requireNonNull = <A>(
  value: A | null,
  reason: DitherUnavailableReason,
): Effect.Effect<A, DitherUnavailable> =>
  requireSome(Option.fromNullishOr(value), reason)

const releaseContext = (gl: WebGL2RenderingContext): void => {
  if (!gl.isContextLost()) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

const acquireContext = (canvas: HTMLCanvasElement) =>
  Effect.acquireRelease(
    Effect.sync(() => canvas.getContext('webgl2', contextAttributes)).pipe(
      Effect.flatMap(context => requireNonNull(context, 'NoContext')),
    ),
    gl => Effect.sync(() => releaseContext(gl)),
  )

const compileShader = (
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): Option.Option<WebGLShader> => {
  const shader = gl.createShader(type)
  if (shader === null) {
    return Option.none()
  }
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    return Option.some(shader)
  }
  console.error('dither shader failed to compile', gl.getShaderInfoLog(shader))
  gl.deleteShader(shader)
  return Option.none()
}

const acquireShader = (
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
) =>
  Effect.acquireRelease(
    Effect.sync(() => compileShader(gl, type, source)).pipe(
      Effect.flatMap(shader => requireSome(shader, 'ShaderFailed')),
    ),
    shader => Effect.sync(() => gl.deleteShader(shader)),
  )

const linkProgram = (
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
  fragmentShader: WebGLShader,
): Option.Option<WebGLProgram> => {
  const program = gl.createProgram()
  if (program === null) {
    return Option.none()
  }
  gl.attachShader(program, vertexShader)
  gl.attachShader(program, fragmentShader)
  gl.linkProgram(program)
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return Option.some(program)
  }
  console.error('dither program failed to link', gl.getProgramInfoLog(program))
  gl.deleteProgram(program)
  return Option.none()
}

const acquireProgram = (
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
  fragmentShader: WebGLShader,
) =>
  Effect.acquireRelease(
    Effect.sync(() => linkProgram(gl, vertexShader, fragmentShader)).pipe(
      Effect.flatMap(program => requireSome(program, 'ProgramFailed')),
    ),
    program => Effect.sync(() => gl.deleteProgram(program)),
  )

const acquireTexture = (gl: WebGL2RenderingContext) =>
  Effect.acquireRelease(
    Effect.sync(() => gl.createTexture()).pipe(
      Effect.flatMap(texture => requireNonNull(texture, 'ResourceFailed')),
    ),
    texture => Effect.sync(() => gl.deleteTexture(texture)),
  )

const prepareTexture = (
  gl: WebGL2RenderingContext,
  texture: WebGLTexture,
): void => {
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  )
}

const bayerMatrix = new Uint8Array([
  0, 192, 48, 240, 128, 64, 176, 112, 32, 224, 16, 208, 160, 96, 144, 80,
])

const bayerUnit = 1

const prepareBayer = (
  gl: WebGL2RenderingContext,
  texture: WebGLTexture,
): void => {
  gl.activeTexture(gl.TEXTURE0 + bayerUnit)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.R8,
    4,
    4,
    0,
    gl.RED,
    gl.UNSIGNED_BYTE,
    bayerMatrix,
  )
  gl.activeTexture(gl.TEXTURE0)
}

const coverGrid = (canvas: HTMLCanvasElement, grid: DitherGrid): void => {
  if (canvas.width < grid.columns) {
    canvas.width = grid.columns
  }
  if (canvas.height < grid.rows) {
    canvas.height = grid.rows
  }
}

const copyDots = (
  surface: HTMLCanvasElement,
  target: CanvasRenderingContext2D,
  { columns, rows, cssWidth, cssHeight }: DitherGrid,
): void => {
  const { canvas } = target
  if (canvas.width !== columns || canvas.height !== rows) {
    canvas.width = columns
    canvas.height = rows
  }
  canvas.style.width = `${cssWidth}px`
  canvas.style.height = `${cssHeight}px`
  target.clearRect(0, 0, columns, rows)
  target.drawImage(
    surface,
    0,
    surface.height - rows,
    columns,
    rows,
    0,
    0,
    columns,
    rows,
  )
}

export const acquireDitherRenderer: Effect.Effect<
  DitherRenderer,
  DitherUnavailable,
  Scope.Scope
> = Effect.gen(function* () {
  const surface = document.createElement('canvas')
  const gl = yield* acquireContext(surface)
  const vertexShader = yield* acquireShader(
    gl,
    gl.VERTEX_SHADER,
    imageShaders.vertex,
  )
  const fragmentShader = yield* acquireShader(
    gl,
    gl.FRAGMENT_SHADER,
    imageShaders.fragment,
  )
  const program = yield* acquireProgram(gl, vertexShader, fragmentShader)
  const gridLocation = gl.getUniformLocation(program, 'u_grid')
  const timeLocation = gl.getUniformLocation(program, 'u_time')
  const revealLocation = gl.getUniformLocation(program, 'u_reveal')
  const inkLocation = gl.getUniformLocation(program, 'u_ink')
  gl.useProgram(program)
  const bayer = yield* acquireTexture(gl)
  prepareBayer(gl, bayer)
  gl.uniform1i(gl.getUniformLocation(program, 'u_image'), 0)
  gl.uniform1i(gl.getUniformLocation(program, 'u_bayer'), bayerUnit)

  return {
    isLost: () => gl.isContextLost(),
    createTexture: () => {
      const texture = gl.createTexture()
      if (texture !== null) {
        prepareTexture(gl, texture)
      }
      return texture
    },
    deleteTexture: texture => () => {
      gl.deleteTexture(texture)
    },
    upload: texture => bitmap => () => {
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        bitmap,
      )
    },
    draw:
      target =>
      ({ grid, texture, time, reveal, ink }) =>
      () => {
        coverGrid(surface, grid)
        gl.viewport(0, 0, grid.columns, grid.rows)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.uniform2i(gridLocation, grid.columns, grid.rows)
        gl.uniform1f(timeLocation, time)
        gl.uniform1f(revealLocation, reveal)
        gl.uniform3f(inkLocation, ink.red, ink.green, ink.blue)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        copyDots(surface, target, grid)
      },
  }
})
