import { Array, Effect, Option, type Scope } from 'effect'

export type GlUnavailableReason =
  | 'NoContext'
  | 'ContextLost'
  | 'ShaderFailed'
  | 'ProgramFailed'
  | 'ResourceFailed'

export type ParallelCompile = Option.Option<KHR_parallel_shader_compile>

const releaseContext = (gl: WebGL2RenderingContext): void => {
  if (!gl.isContextLost()) {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

const nextAnimationFrame = Effect.callback<number>(resume => {
  const handle = window.requestAnimationFrame(timestamp =>
    resume(Effect.succeed(timestamp)),
  )
  return Effect.sync(() => window.cancelAnimationFrame(handle))
})

export const parallelCompile = (gl: WebGL2RenderingContext): ParallelCompile =>
  Option.fromNullishOr(gl.getExtension('KHR_parallel_shader_compile'))

const isLinkSettled = (
  gl: WebGL2RenderingContext,
  parallel: ParallelCompile,
  programs: ReadonlyArray<WebGLProgram>,
): boolean =>
  Option.match(parallel, {
    onNone: () => true,
    onSome: extension =>
      Array.every(programs, program =>
        Boolean(
          gl.getProgramParameter(program, extension.COMPLETION_STATUS_KHR),
        ),
      ),
  })

export const glResources = <E>(
  unavailable: (reason: GlUnavailableReason) => E,
  label: string,
) => {
  const fail = (reason: GlUnavailableReason): Effect.Effect<never, E> =>
    Effect.fail(unavailable(reason))

  const acquire = <A>(
    create: () => A | null,
    release: (value: A) => void,
    reason: GlUnavailableReason = 'ResourceFailed',
  ): Effect.Effect<A, E, Scope.Scope> =>
    Effect.acquireRelease(
      Effect.sync(create).pipe(
        Effect.flatMap(value =>
          value === null ? fail(reason) : Effect.succeed(value),
        ),
      ),
      value => Effect.sync(() => release(value)),
    )

  const acquireContext = (
    canvas: HTMLCanvasElement,
    attributes: WebGLContextAttributes,
  ) =>
    acquire(
      () => canvas.getContext('webgl2', attributes),
      releaseContext,
      'NoContext',
    )

  const acquireShader = (
    gl: WebGL2RenderingContext,
    type: number,
    source: string,
  ) =>
    acquire(
      () => gl.createShader(type),
      shader => gl.deleteShader(shader),
      'ShaderFailed',
    ).pipe(
      Effect.tap(shader =>
        Effect.sync(() => {
          gl.shaderSource(shader, source)
          gl.compileShader(shader)
        }),
      ),
    )

  const acquireProgram = (
    gl: WebGL2RenderingContext,
    vertexShader: WebGLShader,
    fragmentShader: WebGLShader,
  ) =>
    acquire(
      () => gl.createProgram(),
      program => gl.deleteProgram(program),
      'ProgramFailed',
    ).pipe(
      Effect.tap(program =>
        Effect.sync(() => {
          gl.attachShader(program, vertexShader)
          gl.attachShader(program, fragmentShader)
          gl.linkProgram(program)
        }),
      ),
    )

  const reportFailures = (
    gl: WebGL2RenderingContext,
    shaders: ReadonlyArray<WebGLShader>,
    programs: ReadonlyArray<WebGLProgram>,
  ): void => {
    shaders.forEach(shader => {
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error(
          `${label} shader failed to compile`,
          gl.getShaderInfoLog(shader),
        )
      }
    })
    programs.forEach(program => {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error(
          `${label} program failed to link`,
          gl.getProgramInfoLog(program),
        )
      }
    })
  }

  const requireLinked = (
    gl: WebGL2RenderingContext,
    shaders: ReadonlyArray<WebGLShader>,
    programs: ReadonlyArray<WebGLProgram>,
  ): Effect.Effect<void, E> =>
    Effect.suspend(() => {
      const isLinked = Array.every(programs, program =>
        Boolean(gl.getProgramParameter(program, gl.LINK_STATUS)),
      )
      if (isLinked) {
        return Effect.void
      }
      reportFailures(gl, shaders, programs)
      return fail(gl.isContextLost() ? 'ContextLost' : 'ProgramFailed')
    })

  const awaitSettled = (
    gl: WebGL2RenderingContext,
    parallel: ParallelCompile,
    programs: ReadonlyArray<WebGLProgram>,
  ): Effect.Effect<void, E> =>
    nextAnimationFrame.pipe(
      Effect.flatMap(() => {
        if (gl.isContextLost()) {
          return fail('ContextLost')
        }
        return isLinkSettled(gl, parallel, programs)
          ? Effect.void
          : Effect.suspend(() => awaitSettled(gl, parallel, programs))
      }),
    )

  const awaitLinked = (
    gl: WebGL2RenderingContext,
    parallel: ParallelCompile,
    shaders: ReadonlyArray<WebGLShader>,
    programs: ReadonlyArray<WebGLProgram>,
  ): Effect.Effect<void, E> =>
    awaitSettled(gl, parallel, programs).pipe(
      Effect.andThen(requireLinked(gl, shaders, programs)),
    )

  return {
    fail,
    acquire,
    acquireContext,
    acquireShader,
    acquireProgram,
    requireLinked,
    awaitLinked,
  }
}
