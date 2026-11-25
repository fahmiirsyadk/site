import { Data, Effect, Option, type Scope } from 'effect'

import {
  type DitherLayout,
  type Ink,
  bayerMatrix,
  quadVertices,
} from './layout'
import { ditheredImageShaders } from './shaders'

export type DitherUnavailableReason =
  | 'NoContext'
  | 'ShaderFailed'
  | 'ProgramFailed'
  | 'MissingAttribute'
  | 'ResourceFailed'

export class DitherUnavailable extends Data.TaggedError('DitherUnavailable')<{
  readonly reason: DitherUnavailableReason
}> {}

export type DitherPipeline = Readonly<{
  canvas: HTMLCanvasElement
  gl: WebGLRenderingContext
  program: WebGLProgram
  imageTexture: WebGLTexture
  textureBuffer: WebGLBuffer
  textureCoordinateLocation: number
  resolutionLocation: WebGLUniformLocation | null
  timeLocation: WebGLUniformLocation | null
  revealLocation: WebGLUniformLocation | null
  inkLocation: WebGLUniformLocation | null
}>

const contextAttributes: WebGLContextAttributes = {
  alpha: true,
  premultipliedAlpha: false,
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

const releaseContext = (gl: WebGLRenderingContext): void => {
  if (!gl.isContextLost()) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

const acquireContext = (canvas: HTMLCanvasElement) =>
  Effect.acquireRelease(
    Effect.sync(() => canvas.getContext('webgl', contextAttributes)).pipe(
      Effect.flatMap(context => requireNonNull(context, 'NoContext')),
    ),
    gl => Effect.sync(() => releaseContext(gl)),
  )

const compileShader = (
  gl: WebGLRenderingContext,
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
  console.error(
    'dithered-image shader failed to compile',
    gl.getShaderInfoLog(shader),
  )
  gl.deleteShader(shader)
  return Option.none()
}

const acquireShader = (
  gl: WebGLRenderingContext,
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
  gl: WebGLRenderingContext,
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
  console.error(
    'dithered-image program failed to link',
    gl.getProgramInfoLog(program),
  )
  gl.deleteProgram(program)
  return Option.none()
}

const acquireProgram = (
  gl: WebGLRenderingContext,
  vertexShader: WebGLShader,
  fragmentShader: WebGLShader,
) =>
  Effect.acquireRelease(
    Effect.sync(() => linkProgram(gl, vertexShader, fragmentShader)).pipe(
      Effect.flatMap(program => requireSome(program, 'ProgramFailed')),
    ),
    program => Effect.sync(() => gl.deleteProgram(program)),
  )

const acquireAttributeLocation = (
  gl: WebGLRenderingContext,
  program: WebGLProgram,
  name: string,
) =>
  Effect.sync(() => gl.getAttribLocation(program, name)).pipe(
    Effect.flatMap(location =>
      location < 0
        ? Effect.fail(new DitherUnavailable({ reason: 'MissingAttribute' }))
        : Effect.succeed(location),
    ),
  )

const acquireTexture = (gl: WebGLRenderingContext) =>
  Effect.acquireRelease(
    Effect.sync(() => gl.createTexture()).pipe(
      Effect.flatMap(texture => requireNonNull(texture, 'ResourceFailed')),
    ),
    texture => Effect.sync(() => gl.deleteTexture(texture)),
  )

const acquireBuffer = (gl: WebGLRenderingContext) =>
  Effect.acquireRelease(
    Effect.sync(() => gl.createBuffer()).pipe(
      Effect.flatMap(buffer => requireNonNull(buffer, 'ResourceFailed')),
    ),
    buffer => Effect.sync(() => gl.deleteBuffer(buffer)),
  )

const setupPipeline = (
  gl: WebGLRenderingContext,
  program: WebGLProgram,
  resources: Readonly<{
    position: number
    textureCoordinate: number
    imageTexture: WebGLTexture
    bayerTexture: WebGLTexture
    positionBuffer: WebGLBuffer
    textureBuffer: WebGLBuffer
  }>,
): void => {
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, resources.positionBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(quadVertices), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(resources.position)
  gl.vertexAttribPointer(resources.position, 2, gl.FLOAT, false, 0, 0)
  gl.bindBuffer(gl.ARRAY_BUFFER, resources.textureBuffer)
  gl.enableVertexAttribArray(resources.textureCoordinate)
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, resources.bayerTexture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.LUMINANCE,
    4,
    4,
    0,
    gl.LUMINANCE,
    gl.UNSIGNED_BYTE,
    new Uint8Array(bayerMatrix),
  )
  gl.uniform1i(gl.getUniformLocation(program, 'u_bayer'), 1)
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, resources.imageTexture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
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
  gl.uniform1i(gl.getUniformLocation(program, 'u_image'), 0)
}

export const acquireDitherPipeline = (
  canvas: HTMLCanvasElement,
): Effect.Effect<DitherPipeline, DitherUnavailable, Scope.Scope> =>
  Effect.gen(function* () {
    const gl = yield* acquireContext(canvas)
    const vertexShader = yield* acquireShader(
      gl,
      gl.VERTEX_SHADER,
      ditheredImageShaders.vertex,
    )
    const fragmentShader = yield* acquireShader(
      gl,
      gl.FRAGMENT_SHADER,
      ditheredImageShaders.fragment,
    )
    const program = yield* acquireProgram(gl, vertexShader, fragmentShader)
    const position = yield* acquireAttributeLocation(gl, program, 'a_position')
    const textureCoordinate = yield* acquireAttributeLocation(
      gl,
      program,
      'a_texCoord',
    )
    const imageTexture = yield* acquireTexture(gl)
    const bayerTexture = yield* acquireTexture(gl)
    const positionBuffer = yield* acquireBuffer(gl)
    const textureBuffer = yield* acquireBuffer(gl)
    setupPipeline(gl, program, {
      position,
      textureCoordinate,
      imageTexture,
      bayerTexture,
      positionBuffer,
      textureBuffer,
    })
    return {
      canvas,
      gl,
      program,
      imageTexture,
      textureBuffer,
      textureCoordinateLocation: textureCoordinate,
      resolutionLocation: gl.getUniformLocation(program, 'u_resolution'),
      timeLocation: gl.getUniformLocation(program, 'u_time'),
      revealLocation: gl.getUniformLocation(program, 'u_reveal'),
      inkLocation: gl.getUniformLocation(program, 'u_ink'),
    }
  })

export const uploadImage = (
  pipeline: DitherPipeline,
  image: HTMLImageElement,
): void => {
  const { gl } = pipeline
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
  gl.bindTexture(gl.TEXTURE_2D, pipeline.imageTexture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
}

export const applyLayout = (
  pipeline: DitherPipeline,
  layout: DitherLayout,
): void => {
  const { gl, canvas } = pipeline
  if (canvas.width !== layout.canvasWidth) {
    canvas.width = layout.canvasWidth
  }
  if (canvas.height !== layout.canvasHeight) {
    canvas.height = layout.canvasHeight
  }
  canvas.style.width = `${layout.cssWidth}px`
  canvas.style.height = `${layout.cssHeight}px`
  gl.viewport(0, 0, layout.canvasWidth, layout.canvasHeight)
  gl.uniform2f(
    pipeline.resolutionLocation,
    layout.canvasWidth,
    layout.canvasHeight,
  )
  gl.bindBuffer(gl.ARRAY_BUFFER, pipeline.textureBuffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array(layout.textureCoordinates),
    gl.STATIC_DRAW,
  )
  gl.vertexAttribPointer(
    pipeline.textureCoordinateLocation,
    2,
    gl.FLOAT,
    false,
    0,
    0,
  )
}

export const drawFrame = (
  pipeline: DitherPipeline,
  time: number,
  reveal: number,
  ink: Ink,
): void => {
  const { gl } = pipeline
  gl.useProgram(pipeline.program)
  gl.uniform1f(pipeline.timeLocation, time)
  gl.uniform1f(pipeline.revealLocation, reveal)
  gl.uniform3f(pipeline.inkLocation, ink.red, ink.green, ink.blue)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
}
