import { Data, Effect, Option, type Scope } from 'effect'

import {
  floatsPerVertex,
  hollowVertexCount,
} from '../../ps/output/Site.Hollow.Geometry/index.js'
import {
  type HollowUniforms,
  type RasterLayout,
} from '../../ps/output/Site.Hollow.Simulation/index.js'
import { hollowShaders } from './shaders'

export type HollowUnavailableReason =
  | 'NoContext'
  | 'ContextLost'
  | 'ShaderFailed'
  | 'ProgramFailed'
  | 'ResourceFailed'

export class HollowUnavailable extends Data.TaggedError('HollowUnavailable')<{
  readonly reason: HollowUnavailableReason
}> {}

export type HollowRenderer = Readonly<{
  isLost: () => boolean
  resize: (layout: RasterLayout) => () => void
  uploadMoon: (image: HTMLImageElement) => () => void
  draw: (uniforms: HollowUniforms) => () => void
}>

const contextAttributes: WebGLContextAttributes = {
  alpha: true,
  antialias: true,
  depth: true,
  premultipliedAlpha: true,
}

const moonTextureUnit = 2
const bytesPerFloat = 4

const unavailable = (reason: HollowUnavailableReason) =>
  Effect.fail(new HollowUnavailable({ reason }))

const requireNonNull = <A>(
  value: A | null,
  reason: HollowUnavailableReason,
): Effect.Effect<A, HollowUnavailable> =>
  value === null ? unavailable(reason) : Effect.succeed(value)

const releaseContext = (gl: WebGL2RenderingContext): void => {
  if (!gl.isContextLost()) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

export const acquireHollowContext = (canvas: HTMLCanvasElement) =>
  Effect.acquireRelease(
    Effect.sync(() => canvas.getContext('webgl2', contextAttributes)).pipe(
      Effect.flatMap(context => requireNonNull(context, 'NoContext')),
    ),
    gl => Effect.sync(() => releaseContext(gl)),
  )

const acquireShader = (
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
) =>
  Effect.acquireRelease(
    Effect.sync(() => gl.createShader(type)).pipe(
      Effect.flatMap(shader => requireNonNull(shader, 'ShaderFailed')),
      Effect.tap(shader =>
        Effect.sync(() => {
          gl.shaderSource(shader, source)
          gl.compileShader(shader)
        }),
      ),
    ),
    shader => Effect.sync(() => gl.deleteShader(shader)),
  )

const nextAnimationFrame = Effect.callback<number>(resume => {
  const handle = window.requestAnimationFrame(timestamp =>
    resume(Effect.succeed(timestamp)),
  )
  return Effect.sync(() => window.cancelAnimationFrame(handle))
})

const awaitLink = (
  gl: WebGL2RenderingContext,
  maybeParallel: Option.Option<KHR_parallel_shader_compile>,
  program: WebGLProgram,
): Effect.Effect<void, HollowUnavailable> =>
  nextAnimationFrame.pipe(
    Effect.flatMap(() => {
      if (gl.isContextLost()) {
        return unavailable('ContextLost')
      }
      const isSettled = Option.match(maybeParallel, {
        onNone: () => true,
        onSome: parallel =>
          Boolean(
            gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR),
          ),
      })
      return isSettled
        ? Effect.void
        : Effect.suspend(() => awaitLink(gl, maybeParallel, program))
    }),
  )

const reportLinkFailure = (
  gl: WebGL2RenderingContext,
  shaders: ReadonlyArray<WebGLShader>,
  program: WebGLProgram,
): void => {
  shaders.forEach(shader => {
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(
        'hollow mark shader failed to compile',
        gl.getShaderInfoLog(shader),
      )
    }
  })
  console.error(
    'hollow mark program failed to link',
    gl.getProgramInfoLog(program),
  )
}

const acquireProgram = (
  gl: WebGL2RenderingContext,
): Effect.Effect<WebGLProgram, HollowUnavailable, Scope.Scope> =>
  Effect.gen(function* () {
    const maybeParallel = Option.fromNullishOr(
      gl.getExtension('KHR_parallel_shader_compile'),
    )
    const vertex = yield* acquireShader(
      gl,
      gl.VERTEX_SHADER,
      hollowShaders.vertex,
    )
    const fragment = yield* acquireShader(
      gl,
      gl.FRAGMENT_SHADER,
      hollowShaders.fragment,
    )
    const program = yield* Effect.acquireRelease(
      Effect.sync(() => gl.createProgram()).pipe(
        Effect.flatMap(value => requireNonNull(value, 'ProgramFailed')),
        Effect.tap(value =>
          Effect.sync(() => {
            gl.attachShader(value, vertex)
            gl.attachShader(value, fragment)
            gl.linkProgram(value)
          }),
        ),
      ),
      value => Effect.sync(() => gl.deleteProgram(value)),
    )
    yield* awaitLink(gl, maybeParallel, program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      reportLinkFailure(gl, [vertex, fragment], program)
      return yield* unavailable(
        gl.isContextLost() ? 'ContextLost' : 'ProgramFailed',
      )
    }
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
    const buffer = yield* Effect.acquireRelease(
      Effect.sync(() => gl.createBuffer()).pipe(
        Effect.flatMap(value => requireNonNull(value, 'ResourceFailed')),
      ),
      value => Effect.sync(() => gl.deleteBuffer(value)),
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
    const texture = yield* Effect.acquireRelease(
      Effect.sync(() => gl.createTexture()).pipe(
        Effect.flatMap(value => requireNonNull(value, 'ResourceFailed')),
      ),
      value => Effect.sync(() => gl.deleteTexture(value)),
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
