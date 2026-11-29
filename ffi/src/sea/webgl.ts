import { Data, Effect, type Scope } from 'effect'

import compositeFragment from './shaders/composite.frag?raw'
import footerFragment from './shaders/footer.frag?raw'
import footerVertex from './shaders/footer.vert?raw'

import {
  type GlUnavailableReason,
  glResources,
  parallelCompile,
} from '#ffi/glResources.ts'
import { type RenderLayout, type SeaUniforms } from '#ps/Site.Ffi.SeaFooter'

export class SeaUnavailable extends Data.TaggedError('SeaUnavailable')<{
  readonly reason: GlUnavailableReason
}> {}

export type SeaRenderer = Readonly<{
  isLost: () => boolean
  resize: (layout: RenderLayout) => () => void
  draw: (layout: RenderLayout) => (uniforms: SeaUniforms) => () => void
}>

const seaShaders = {
  vertex: footerVertex,
  sceneFragment: footerFragment,
  compositeFragment,
}

const contextAttributes: WebGLContextAttributes = {
  alpha: true,
  premultipliedAlpha: true,
  antialias: false,
  depth: false,
  stencil: false,
}

const cloudQuality = 0.6

const resources = glResources(reason => new SeaUnavailable({ reason }), 'sea')

export const acquireSeaContext = (canvas: HTMLCanvasElement) =>
  resources.acquireContext(canvas, contextAttributes)

type SeaPrograms = Readonly<{
  scene: WebGLProgram
  composite: WebGLProgram
}>

const acquirePrograms = (
  gl: WebGL2RenderingContext,
): Effect.Effect<SeaPrograms, SeaUnavailable, Scope.Scope> =>
  Effect.gen(function* () {
    const parallel = parallelCompile(gl)
    const vertex = yield* resources.acquireShader(
      gl,
      gl.VERTEX_SHADER,
      seaShaders.vertex,
    )
    const sceneFragment = yield* resources.acquireShader(
      gl,
      gl.FRAGMENT_SHADER,
      seaShaders.sceneFragment,
    )
    const compositeFragment = yield* resources.acquireShader(
      gl,
      gl.FRAGMENT_SHADER,
      seaShaders.compositeFragment,
    )
    const scene = yield* resources.acquireProgram(gl, vertex, sceneFragment)
    const composite = yield* resources.acquireProgram(
      gl,
      vertex,
      compositeFragment,
    )
    yield* resources.awaitLinked(
      gl,
      parallel,
      [vertex, sceneFragment, compositeFragment],
      [scene, composite],
    )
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
    const texture = yield* resources.acquire(
      () => gl.createTexture(),
      value => gl.deleteTexture(value),
    )
    const framebuffer = yield* resources.acquire(
      () => gl.createFramebuffer(),
      value => gl.deleteFramebuffer(value),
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
      return yield* resources.fail('ResourceFailed')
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
