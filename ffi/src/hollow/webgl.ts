import { Data, Effect, type Scope } from 'effect'

import markFragment from './shaders/mark.frag?raw'
import markVertex from './shaders/mark.vert?raw'

import {
  type GlUnavailableReason,
  glResources,
  parallelCompile,
} from '#ffi/glResources.ts'
import { type HollowUniforms, type RasterLayout } from '#ps/Site.Ffi.HollowMark'
import { floatsPerVertex, hollowVertexCount } from '#ps/Site.Hollow.Geometry'

export class HollowUnavailable extends Data.TaggedError('HollowUnavailable')<{
  readonly reason: GlUnavailableReason
}> {}

export type HollowRenderer = Readonly<{
  isLost: () => boolean
  resize: (layout: RasterLayout) => () => void
  uploadMoon: (image: HTMLImageElement) => () => void
  draw: (uniforms: HollowUniforms) => () => void
}>

const hollowShaders = {
  vertex: markVertex,
  fragment: markFragment,
}

const contextAttributes: WebGLContextAttributes = {
  alpha: true,
  antialias: true,
  depth: true,
  premultipliedAlpha: true,
}

const moonTextureUnit = 2
const bytesPerFloat = 4

const resources = glResources(
  reason => new HollowUnavailable({ reason }),
  'hollow mark',
)

export const acquireHollowContext = (canvas: HTMLCanvasElement) =>
  resources.acquireContext(canvas, contextAttributes)

const acquireProgram = (
  gl: WebGL2RenderingContext,
): Effect.Effect<WebGLProgram, HollowUnavailable, Scope.Scope> =>
  Effect.gen(function* () {
    const parallel = parallelCompile(gl)
    const vertex = yield* resources.acquireShader(
      gl,
      gl.VERTEX_SHADER,
      hollowShaders.vertex,
    )
    const fragment = yield* resources.acquireShader(
      gl,
      gl.FRAGMENT_SHADER,
      hollowShaders.fragment,
    )
    const program = yield* resources.acquireProgram(gl, vertex, fragment)
    yield* resources.awaitLinked(gl, parallel, [vertex, fragment], [program])
    return program
  })

const bindAttribute = (
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  name: string,
  size: number,
  offset: number,
): void => {
  const location = gl.getAttribLocation(program, name)
  if (location < 0) {
    return
  }
  gl.enableVertexAttribArray(location)
  gl.vertexAttribPointer(
    location,
    size,
    gl.FLOAT,
    false,
    floatsPerVertex * bytesPerFloat,
    offset * bytesPerFloat,
  )
}

const acquireMesh = (
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  vertices: Float32Array,
): Effect.Effect<void, HollowUnavailable, Scope.Scope> =>
  Effect.gen(function* () {
    const buffer = yield* resources.acquire(
      () => gl.createBuffer(),
      value => gl.deleteBuffer(value),
    )
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
    bindAttribute(gl, program, 'a_position', 3, 0)
    bindAttribute(gl, program, 'a_normal', 3, 3)
    bindAttribute(gl, program, 'a_region', 1, 6)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.disable(gl.CULL_FACE)
  })

const whitePixel = new Uint8Array([255, 255, 255, 255])

const acquireMoonTexture = (
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
): Effect.Effect<WebGLTexture, HollowUnavailable, Scope.Scope> =>
  Effect.gen(function* () {
    const texture = yield* resources.acquire(
      () => gl.createTexture(),
      value => gl.deleteTexture(value),
    )
    gl.activeTexture(gl.TEXTURE0 + moonTextureUnit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      whitePixel,
    )
    gl.useProgram(program)
    gl.uniform1i(
      gl.getUniformLocation(program, 'u_moon_texture'),
      moonTextureUnit,
    )
    return texture
  })

export const acquireHollowRenderer =
  (gl: WebGL2RenderingContext) =>
  (
    vertices: Float32Array,
  ): Effect.Effect<HollowRenderer, HollowUnavailable, Scope.Scope> =>
    Effect.gen(function* () {
      const program = yield* acquireProgram(gl)
      yield* acquireMesh(gl, program, vertices)
      const texture = yield* acquireMoonTexture(gl, program)

      const angle = gl.getUniformLocation(program, 'u_angle')
      const cubeAngle = gl.getUniformLocation(program, 'u_cube_angle')
      const aspect = gl.getUniformLocation(program, 'u_aspect')
      const time = gl.getUniformLocation(program, 'u_time')
      const labHover = gl.getUniformLocation(program, 'u_lab_hover')
      const intro = gl.getUniformLocation(program, 'u_intro')

      return {
        isLost: () => gl.isContextLost(),
        resize: layout => () => {
          gl.viewport(0, 0, layout.canvasWidth, layout.canvasHeight)
        },
        uploadMoon: image => () => {
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
          gl.activeTexture(gl.TEXTURE0 + moonTextureUnit)
          gl.bindTexture(gl.TEXTURE_2D, texture)
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            image,
          )
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
        },
        draw: uniforms => () => {
          gl.useProgram(program)
          gl.clearColor(0, 0, 0, 0)
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
          gl.uniform1f(angle, uniforms.angle)
          gl.uniform1f(cubeAngle, uniforms.cubeAngle)
          gl.uniform1f(aspect, uniforms.aspect)
          gl.uniform1f(time, uniforms.time)
          gl.uniform1f(labHover, uniforms.labHover)
          gl.uniform1f(intro, uniforms.intro)
          gl.drawArrays(gl.TRIANGLES, 0, hollowVertexCount)
        },
      }
    })
