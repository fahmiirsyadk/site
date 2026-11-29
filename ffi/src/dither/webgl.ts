import { Data, Effect, type Scope } from 'effect'

import imageFragment from './shaders/image.frag?raw'
import imageVertex from './shaders/image.vert?raw'

import { type GlUnavailableReason, glResources } from '#ffi/glResources.ts'
import { type DitherGrid, type Ink } from '#ps/Site.Ffi.DitherRoot'

export class DitherUnavailable extends Data.TaggedError('DitherUnavailable')<{
  readonly reason: GlUnavailableReason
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

const imageShaders = {
  vertex: imageVertex,
  fragment: imageFragment,
}

const contextAttributes: WebGLContextAttributes = {
  alpha: true,
  antialias: false,
  depth: false,
}

const resources = glResources(
  reason => new DitherUnavailable({ reason }),
  'dither',
)

const acquireTexture = (gl: WebGL2RenderingContext) =>
  resources.acquire(
    () => gl.createTexture(),
    texture => gl.deleteTexture(texture),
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
  const gl = yield* resources.acquireContext(surface, contextAttributes)
  const vertexShader = yield* resources.acquireShader(
    gl,
    gl.VERTEX_SHADER,
    imageShaders.vertex,
  )
  const fragmentShader = yield* resources.acquireShader(
    gl,
    gl.FRAGMENT_SHADER,
    imageShaders.fragment,
  )
  const program = yield* resources.acquireProgram(
    gl,
    vertexShader,
    fragmentShader,
  )
  yield* resources.requireLinked(gl, [vertexShader, fragmentShader], [program])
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
