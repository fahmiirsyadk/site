import { Effect, Exit, Fiber, Scope } from 'effect'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { hollowVertexCount } from '../../ps/output/Site.Hollow.Geometry/index.js'
import { attachHollowMark } from '../../ps/output/Site.HollowMark/index.js'
import { packedMeshByteLength } from './mesh'

type FakeContext = Readonly<{
  gl: unknown
  calls: Array<string>
  lose: () => void
  restore: () => void
}>

const fakeWebGl = (): FakeContext => {
  const calls: Array<string> = []
  const context = { isLost: false }
  const results: Record<string, (...args: ReadonlyArray<unknown>) => unknown> =
    {
      createShader: () => ({}),
      createProgram: () => ({}),
      createTexture: () => ({}),
      createBuffer: () => ({}),
      getAttribLocation: () => 0,
      getShaderParameter: () => true,
      getProgramParameter: () => true,
      getUniformLocation: () => ({}),
      isContextLost: () => context.isLost,
      getExtension: name =>
        name === 'WEBGL_lose_context'
          ? { loseContext: () => calls.push('loseContext') }
          : null,
    }
  const gl = new Proxy(
    {},
    {
      get: (_target, property) => {
        if (typeof property !== 'string') {
          return undefined
        }
        if (/^[A-Z_0-9]+$/.test(property)) {
          return property
        }
        return (...args: ReadonlyArray<unknown>) => {
          calls.push(property)
          return property in results ? results[property]?.(...args) : undefined
        }
      },
    },
  )
  return {
    gl,
    calls,
    lose: () => {
      context.isLost = true
    },
    restore: () => {
      context.isLost = false
    },
  }
}

const originalGetContext = HTMLCanvasElement.prototype.getContext

const serveContexts = (next: () => unknown): void => {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: next,
  })
}

const pendingFrames = new Map<number, FrameRequestCallback>()
const frameClock = { lastHandle: 0, now: 0 }

const runFrame = (): void => {
  frameClock.now += 16
  const callbacks = [...pendingFrames.values()]
  pendingFrames.clear()
  callbacks.forEach(callback => callback(frameClock.now))
}

const nextTask = (): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, 0))

const settle = async (frames = 4): Promise<void> => {
  await Array.from({ length: frames }).reduce<Promise<void>>(async previous => {
    await previous
    await nextTask()
    runFrame()
  }, Promise.resolve())
  await nextTask()
}

const intersections: Array<IntersectionObserverCallback> = []

class FakeIntersectionObserver {
  readonly callback: IntersectionObserverCallback
  isConnected = true

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback
    intersections.push(callback)
  }

  observe(): void {}

  unobserve(): void {}

  disconnect(): void {
    const index = intersections.indexOf(this.callback)
    if (index >= 0) {
      intersections.splice(index, 1)
    }
  }
}

class FakeResizeObserver {
  observe(): void {}

  disconnect(): void {}
}

const scrollIntoView = (isIntersecting: boolean): void => {
  intersections.forEach(callback => {
    Reflect.apply(callback, undefined, [[{ isIntersecting }]])
  })
}

const reduceMotion = (reduce: boolean): void => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }))
}

const setVisibility = (state: DocumentVisibilityState): void => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  })
  document.dispatchEvent(new Event('visibilitychange'))
}

class FakeMoon extends EventTarget {
  decoding = ''
  src = ''
  complete = false
  naturalWidth = 0

  removeAttribute(name: string): void {
    if (name === 'src') {
      this.src = ''
    }
  }

  finishLoading(): void {
    this.complete = true
    this.naturalWidth = 1024
    this.dispatchEvent(new Event('load'))
  }
}

const moons: Array<FakeMoon> = []

class TrackedMoon extends FakeMoon {
  constructor() {
    super()
    moons.push(this)
  }
}

const meshBytes = new Uint8Array(packedMeshByteLength(hollowVertexCount))

type MeshRequest = Readonly<{ url: string; signal: AbortSignal | undefined }>

const meshRequests: Array<MeshRequest> = []

const serveMesh = (respond: () => Promise<Response>): void => {
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    meshRequests.push({ url, signal: init?.signal ?? undefined })
    return respond()
  })
}

let scope: Scope.Closeable
let mounted: Fiber.Fiber<void>

const mountMark = (): HTMLCanvasElement => {
  document.body.innerHTML = `
    <canvas class="hollow-mark" data-lab-interaction="idle" data-hollow="starting"></canvas>
  `
  const canvas = document.querySelector('canvas')
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('canvas fixture missing')
  }
  canvas.setPointerCapture = () => undefined
  scope = Scope.makeUnsafe()
  mounted = Effect.runFork(Scope.provide(attachHollowMark(canvas), scope))
  return canvas
}

const unmount = (): void => {
  Effect.runFork(Fiber.interrupt(mounted))
  Effect.runSync(Scope.close(scope, Exit.void))
}

const draws = (calls: ReadonlyArray<string>): number =>
  calls.filter(call => call === 'drawArrays').length

const countOf = (calls: ReadonlyArray<string>, name: string): number =>
  calls.filter(call => call === name).length

const startInView = async (reduce: boolean) => {
  reduceMotion(reduce)
  const context = fakeWebGl()
  serveContexts(() => context.gl)
  const canvas = mountMark()
  await settle()
  scrollIntoView(true)
  await settle()
  return { ...context, canvas }
}

const pointer = (canvas: HTMLCanvasElement, type: string, x: number): void => {
  canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: 10 }))
}

beforeEach(() => {
  vi.restoreAllMocks()
  pendingFrames.clear()
  intersections.length = 0
  moons.length = 0
  meshRequests.length = 0
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  vi.stubGlobal('Image', TrackedMoon)
  serveMesh(() => Promise.resolve(new Response(meshBytes)))
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
    frameClock.lastHandle += 1
    pendingFrames.set(frameClock.lastHandle, callback)
    return frameClock.lastHandle
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(handle => {
    pendingFrames.delete(handle)
  })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 64, 64),
  )
  setVisibility('visible')
})

afterEach(() => {
  unmount()
  vi.unstubAllGlobals()
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: originalGetContext,
  })
})

describe('the hollow mark', () => {
  test('loads and asks for nothing until the browser is idle', async () => {
    reduceMotion(false)
    const idleCallbacks: Array<IdleRequestCallback> = []
    vi.stubGlobal('requestIdleCallback', (callback: IdleRequestCallback) =>
      idleCallbacks.push(callback),
    )
    vi.stubGlobal('cancelIdleCallback', () => undefined)
    const context = fakeWebGl()
    serveContexts(() => context.gl)
    const canvas = mountMark()
    await settle()

    expect(meshRequests).toEqual([])
    expect(moons).toEqual([])
    expect(context.calls).toEqual([])

    idleCallbacks
      .splice(0)
      .forEach(callback =>
        callback({ didTimeout: false, timeRemaining: () => 50 }),
      )
    await settle()
    scrollIntoView(true)
    await settle()

    expect(canvas.getAttribute('data-hollow')).toBe('ready')
  })

  test('shows the mark once its first frame is drawn', async () => {
    const { canvas, calls } = await startInView(false)

    expect(canvas.getAttribute('data-hollow')).toBe('ready')
    expect(draws(calls)).toBeGreaterThan(0)
    expect(canvas.width).toBe(64)
    expect(canvas.height).toBe(64)
    expect(meshRequests.map(({ url }) => url)).toEqual(['/hollow-mesh.bin'])
    expect(moons.map(({ src }) => src)).toEqual([
      '/assets/images/lroc-color-1k.webp',
    ])
  })

  test('uploads the whole mesh once', async () => {
    const { calls } = await startInView(false)

    expect(countOf(calls, 'bufferData')).toBe(1)
    expect(calls).toContain('drawArrays')
  })

  test('keeps animating while motion is allowed', async () => {
    const { calls } = await startInView(false)
    const before = draws(calls)
    await settle(5)

    expect(draws(calls)).toBe(before + 5)
  })

  test('draws nothing until it comes near the screen', async () => {
    reduceMotion(false)
    const { gl, calls } = fakeWebGl()
    serveContexts(() => gl)
    const canvas = mountMark()
    await settle(6)

    expect(draws(calls)).toBe(0)
    expect(pendingFrames.size).toBe(0)
    expect(canvas.getAttribute('data-hollow')).toBe('starting')
  })

  test('stops drawing when scrolled away or the tab is hidden', async () => {
    const { calls } = await startInView(false)
    scrollIntoView(false)
    const offScreen = draws(calls)
    await settle(3)

    expect(pendingFrames.size).toBe(0)
    expect(draws(calls)).toBe(offScreen)

    scrollIntoView(true)
    setVisibility('hidden')
    const hidden = draws(calls)
    await settle(3)

    expect(draws(calls)).toBe(hidden)

    setVisibility('visible')
    await settle(1)

    expect(draws(calls)).toBeGreaterThan(hidden)
  })

  test('shows the grab cursor state while dragged', async () => {
    const { canvas } = await startInView(false)
    pointer(canvas, 'pointerdown', 10)

    expect(canvas.getAttribute('data-dragging')).toBe('true')

    pointer(canvas, 'pointermove', 30)

    expect(canvas.getAttribute('data-dragging')).toBe('true')

    pointer(canvas, 'pointerup', 30)

    expect(canvas.getAttribute('data-dragging')).toBe('false')

    pointer(canvas, 'pointerdown', 10)
    pointer(canvas, 'pointercancel', 10)

    expect(canvas.getAttribute('data-dragging')).toBe('false')
  })
})

describe('with reduced motion', () => {
  test('draws one still frame and then waits', async () => {
    const { canvas, calls } = await startInView(true)
    const still = draws(calls)
    await settle(5)

    expect(canvas.getAttribute('data-hollow')).toBe('ready')
    expect(still).toBe(1)
    expect(draws(calls)).toBe(still)
    expect(pendingFrames.size).toBe(0)
  })

  test('redraws once when the moon texture arrives', async () => {
    const { calls } = await startInView(true)
    const textures = countOf(calls, 'texImage2D')
    moons.forEach(moon => moon.finishLoading())
    await settle(3)

    expect(countOf(calls, 'texImage2D')).toBe(textures + 1)
    expect(draws(calls)).toBe(2)
  })

  test('redraws once when the lab link engages the mark', async () => {
    const { canvas, calls } = await startInView(true)
    canvas.setAttribute('data-lab-interaction', 'hovered')
    await settle(3)

    expect(draws(calls)).toBe(2)
  })

  test('redraws when the mark is dragged', async () => {
    const { canvas, calls } = await startInView(true)
    pointer(canvas, 'pointerdown', 10)
    pointer(canvas, 'pointermove', 40)
    await settle(2)

    expect(draws(calls)).toBe(2)
  })
})

describe('the mesh', () => {
  test('marks the mark failed without asking for a context when it cannot load', async () => {
    reduceMotion(true)
    serveMesh(() => Promise.resolve(new Response('missing', { status: 404 })))
    const requests = { count: 0 }
    serveContexts(() => {
      requests.count += 1
      return null
    })
    const canvas = mountMark()
    await settle(3)

    expect(canvas.getAttribute('data-hollow')).toBe('failed')
    expect(requests.count).toBe(0)
  })

  test('marks the mark failed when the bytes are not a whole mesh', async () => {
    reduceMotion(true)
    serveMesh(() => Promise.resolve(new Response(meshBytes.slice(1))))
    const { gl } = fakeWebGl()
    serveContexts(() => gl)
    const canvas = mountMark()
    await settle(3)

    expect(canvas.getAttribute('data-hollow')).toBe('failed')
  })

  test('stops downloading when the mark leaves first', async () => {
    reduceMotion(true)
    serveMesh(() => new Promise<Response>(() => undefined))
    const { gl } = fakeWebGl()
    serveContexts(() => gl)
    mountMark()
    await settle(1)
    unmount()

    expect(meshRequests.map(({ signal }) => signal?.aborted)).toEqual([true])
    expect(moons.map(({ src }) => src)).toEqual([''])
  })
})

describe('the WebGL context', () => {
  test('is asked for again until the browser can give one', async () => {
    reduceMotion(true)
    const { gl } = fakeWebGl()
    const requests = { count: 0 }
    serveContexts(() => {
      requests.count += 1
      return requests.count < 3 ? null : gl
    })
    const canvas = mountMark()

    await settle(1)

    expect(canvas.getAttribute('data-hollow')).toBe('retrying')

    await vi.waitFor(
      async () => {
        scrollIntoView(true)
        await settle(2)
        expect(canvas.getAttribute('data-hollow')).toBe('ready')
      },
      { timeout: 3000 },
    )
  })

  test('stops drawing when lost and rebuilds when restored', async () => {
    const { canvas, calls, lose, restore } = await startInView(false)
    moons.forEach(moon => moon.finishLoading())
    await settle(1)
    lose()
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    await settle(1)
    const lost = draws(calls)
    const textures = countOf(calls, 'texImage2D')
    await settle(3)

    expect(canvas.getAttribute('data-hollow')).toBe('lost')
    expect(draws(calls)).toBe(lost)
    expect(pendingFrames.size).toBe(0)

    restore()
    canvas.dispatchEvent(new Event('webglcontextrestored'))
    await settle()
    scrollIntoView(true)
    await settle()

    expect(countOf(calls, 'linkProgram')).toBe(2)
    expect(countOf(calls, 'bufferData')).toBe(2)
    expect(countOf(calls, 'texImage2D')).toBe(textures + 2)
    expect(canvas.getAttribute('data-hollow')).toBe('ready')
    expect(draws(calls)).toBeGreaterThan(lost)
  })

  test('is released with everything built on it when the mark leaves', async () => {
    const { canvas, calls } = await startInView(false)
    unmount()
    const atUnmount = draws(calls)
    canvas.setAttribute('data-lab-interaction', 'hovered')
    pointer(canvas, 'pointerdown', 10)
    moons.forEach(moon => moon.finishLoading())
    scrollIntoView(true)
    await settle(3)

    expect(countOf(calls, 'loseContext')).toBe(1)
    expect(countOf(calls, 'deleteProgram')).toBe(1)
    expect(countOf(calls, 'deleteShader')).toBe(2)
    expect(countOf(calls, 'deleteBuffer')).toBe(1)
    expect(countOf(calls, 'deleteTexture')).toBe(1)
    expect(intersections).toHaveLength(0)
    expect(pendingFrames.size).toBe(0)
    expect(draws(calls)).toBe(atUnmount)
    expect(canvas.hasAttribute('data-dragging')).toBe(false)
  })
})
