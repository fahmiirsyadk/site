import { Array, Data, Effect, Option, type Scope } from 'effect'

import {
  type RenderLayout,
  type SeaUniforms,
} from '../../ps/output/Site.Sea.Simulation/index.js'
import { seaShaders } from './shaders'

export type SeaUnavailableReason =
  | 'NoContext'
  | 'ContextLost'
  | 'ShaderFailed'
  | 'ProgramFailed'
  | 'ResourceFailed'

export class SeaUnavailable extends Data.TaggedError('SeaUnavailable')<{
  readonly reason: SeaUnavailableReason
}> {}

export type SeaRenderer = Readonly<{
  isLost: () => boolean
  resize: (layout: RenderLayout) => () => void
  draw: (layout: RenderLayout) => (uniforms: SeaUniforms) => () => void
}>

const contextAttributes: WebGLContextAttributes = {
  alpha: true,
  premultipliedAlpha: true,
  antialias: false,
  depth: false,
  stencil: false,
}

const cloudQuality = 0.6

const unavailable = (reason: SeaUnavailableReason) =>
  Effect.fail(new SeaUnavailable({ reason }))

const requireNonNull = <A>(
  value: A | null,
  reason: SeaUnavailableReason,
): Effect.Effect<A, SeaUnavailable> =>
  value === null ? unavailable(reason) : Effect.succeed(value)

const releaseContext = (gl: WebGL2RenderingContext): void => {
  if (!gl.isContextLost()) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

export const acquireSeaContext = (canvas: HTMLCanvasElement) =>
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

const acquireProgram = (
  gl: WebGL2RenderingContext,
  vertexShader: WebGLShader,
  fragmentShader: WebGLShader,
) =>
  Effect.acquireRelease(
    Effect.sync(() => gl.createProgram()).pipe(
      Effect.flatMap(program => requireNonNull(program, 'ProgramFailed')),
      Effect.tap(program =>
        Effect.sync(() => {
          gl.attachShader(program, vertexShader)
          gl.attachShader(program, fragmentShader)
          gl.linkProgram(program)
        }),
      ),
    ),
    program => Effect.sync(() => gl.deleteProgram(program)),
  )

const nextAnimationFrame = Effect.callback<number>(resume => {
  const handle = window.requestAnimationFrame(timestamp =>
    resume(Effect.succeed(timestamp)),
  )
  return Effect.sync(() => window.cancelAnimationFrame(handle))
})

const isLinkSettled = (
  gl: WebGL2RenderingContext,
  maybeParallel: Option.Option<KHR_parallel_shader_compile>,
  programs: ReadonlyArray<WebGLProgram>,
): boolean =>
  Option.match(maybeParallel, {
    onNone: () => true,
    onSome: parallel =>
      Array.every(programs, program =>
        Boolean(
          gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR),
        ),
      ),
  })

const awaitLinks = (
  gl: WebGL2RenderingContext,
  maybeParallel: Option.Option<KHR_parallel_shader_compile>,
  programs: ReadonlyArray<WebGLProgram>,
): Effect.Effect<void, SeaUnavailable> =>
  nextAnimationFrame.pipe(
    Effect.flatMap(() => {
      if (gl.isContextLost()) {
        return unavailable('ContextLost')
      }
      return isLinkSettled(gl, maybeParallel, programs)
        ? Effect.void
        : Effect.suspend(() => awaitLinks(gl, maybeParallel, programs))
    }),
  )

const reportLinkFailure = (
  gl: WebGL2RenderingContext,
  shaders: ReadonlyArray<WebGLShader>,
  programs: ReadonlyArray<WebGLProgram>,
): void => {
  shaders.forEach(shader => {
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('sea shader failed to compile', gl.getShaderInfoLog(shader))
    }
  })
  programs.forEach(program => {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error('sea program failed to link', gl.getProgramInfoLog(program))
    }
  })
}

type SeaPrograms = Readonly<{
  scene: WebGLProgram
  composite: WebGLProgram
}>

const acquirePrograms = (
  gl: WebGL2RenderingContext,
): Effect.Effect<SeaPrograms, SeaUnavailable, Scope.Scope> =>
  Effect.gen(function* () {
    const maybeParallel = Option.fromNullishOr(
      gl.getExtension('KHR_parallel_shader_compile'),
    )
    const vertex = yield* acquireShader(gl, gl.VERTEX_SHADER, seaShaders.vertex)
    const sceneFragment = yield* acquireShader(
      gl,
      gl.FRAGMENT_SHADER,
      seaShaders.sceneFragment,
    )
    const compositeFragment = yield* acquireShader(
      gl,
      gl.FRAGMENT_SHADER,
      seaShaders.compositeFragment,
    )
    const scene = yield* acquireProgram(gl, vertex, sceneFragment)
    const composite = yield* acquireProgram(gl, vertex, compositeFragment)
    const programs = [scene, composite]
    yield* awaitLinks(gl, maybeParallel, programs)
    const isLinked = Array.every(programs, program =>
      Boolean(gl.getProgramParameter(program, gl.LINK_STATUS)),
    )
    if (!isLinked) {
      reportLinkFailure(
        gl,
        [vertex, sceneFragment, compositeFragment],
        programs,
      )
      return yield* unavailable(
        gl.isContextLost() ? 'ContextLost' : 'ProgramFailed',
      )
    }
    return { scene, composite }
  })

const allocateTexture = (
  gl: WebGL2RenderingContext,
  texture: WebGLTexture,
  width: number,
  height: number,
): void => {
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    width,
    height,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  )
}

type SeaTarget = Readonly<{
  texture: WebGLTexture
  framebuffer: WebGLFramebuffer
}>

const acquireTarget = (
  gl: WebGL2RenderingContext,
): Effect.Effect<SeaTarget, SeaUnavailable, Scope.Scope> =>
  Effect.gen(function* () {
    const texture = yield* Effect.acquireRelease(
      Effect.sync(() => gl.createTexture()).pipe(
        Effect.flatMap(value => requireNonNull(value, 'ResourceFailed')),
      ),
      value => Effect.sync(() => gl.deleteTexture(value)),
    )
    const framebuffer = yield* Effect.acquireRelease(
      Effect.sync(() => gl.createFramebuffer()).pipe(
        Effect.flatMap(value => requireNonNull(value, 'ResourceFailed')),
      ),
      value => Effect.sync(() => gl.deleteFramebuffer(value)),
    )
    allocateTexture(gl, texture, 1, 1)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0,
    )
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      return yield* unavailable('ResourceFailed')
    }
    return { texture, framebuffer }
  })

export const acquireSeaRenderer = (
  gl: WebGL2RenderingContext,
): Effect.Effect<SeaRenderer, SeaUnavailable, Scope.Scope> =>
  Effect.gen(function* () {
    const { scene, composite } = yield* acquirePrograms(gl)
    const { texture, framebuffer } = yield* acquireTarget(gl)

    const time = gl.getUniformLocation(scene, 't')
    const resolution = gl.getUniformLocation(scene, 'r')
    const cubeOffset = gl.getUniformLocation(scene, 'cubeOff')
    const cubeVelocity = gl.getUniformLocation(scene, 'cubeVel')
    const dark = gl.getUniformLocation(scene, 'uiDark')
    const intro = gl.getUniformLocation(scene, 'seaIntro')
    const labHover = gl.getUniformLocation(scene, 'labHover')
    const outputSize = gl.getUniformLocation(composite, 'outputSize')
    const ditherPixelSize = gl.getUniformLocation(composite, 'ditherPx')
    const compositeDark = gl.getUniformLocation(composite, 'uiDark')

    gl.useProgram(scene)
    gl.uniform1f(gl.getUniformLocation(scene, 'cloudQ'), cloudQuality)
    gl.uniform1f(gl.getUniformLocation(scene, 'seaColorPass'), 1)
    gl.useProgram(composite)
    gl.uniform1i(gl.getUniformLocation(composite, 'seaTexture'), 0)

    return {
      isLost: () => gl.isContextLost(),
      resize: layout => () => {
        allocateTexture(gl, texture, layout.sceneWidth, layout.sceneHeight)
        gl.useProgram(composite)
        gl.uniform2f(outputSize, layout.canvasWidth, layout.canvasHeight)
        gl.uniform1f(ditherPixelSize, layout.pixelRatio)
      },
      draw: layout => uniforms => () => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
        gl.viewport(0, 0, layout.sceneWidth, layout.sceneHeight)
        gl.useProgram(scene)
        gl.uniform1f(time, uniforms.time)
        gl.uniform2f(resolution, uniforms.resolution.x, uniforms.resolution.y)
        gl.uniform2f(cubeOffset, uniforms.cube.x, uniforms.cube.y)
        gl.uniform2f(cubeVelocity, uniforms.velocity.x, uniforms.velocity.y)
        gl.uniform1f(dark, uniforms.dark)
        gl.uniform1f(intro, uniforms.intro)
        gl.uniform1f(labHover, uniforms.labHover)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.viewport(0, 0, layout.canvasWidth, layout.canvasHeight)
        gl.useProgram(composite)
        gl.uniform1f(compositeDark, uniforms.dark)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      },
    }
  })
