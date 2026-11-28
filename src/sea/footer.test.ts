import { Effect, Exit, Scope } from 'effect'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { attachSeaFooter } from '../../ps/output/Site.SeaFooter/index.js'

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
      createFramebuffer: () => ({}),
      getShaderParameter: () => true,
      getProgramParameter: () => true,
      getUniformLocation: () => ({}),
      checkFramebufferStatus: () => 'FRAMEBUFFER_COMPLETE',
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

let scope: Scope.Closeable

const mountFooter = (): HTMLCanvasElement => {
  document.body.innerHTML = `
    <div id="sea-footer" data-lab-interaction="idle">
      <canvas id="sea-canvas" data-sea="starting"></canvas>
    </div>
  `
  const canvas = document.querySelector('canvas')
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('canvas fixture missing')
  }
  canvas.setPointerCapture = () => undefined
  scope = Scope.makeUnsafe()
  Effect.runFork(Scope.provide(attachSeaFooter(canvas), scope))
  return canvas
}

const unmount = (): void => {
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
  const canvas = mountFooter()
  await settle()
  scrollIntoView(true)
  await settle()
  return { ...context, canvas }
}

beforeEach(() => {
  vi.restoreAllMocks()
  pendingFrames.clear()
  intersections.length = 0
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
    frameClock.lastHandle += 1
    pendingFrames.set(frameClock.lastHandle, callback)
    return frameClock.lastHandle
  })
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(handle => {
    pendingFrames.delete(handle)
  })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 600, 300),
  )
  setVisibility('visible')
  document.documentElement.classList.remove('dark')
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

describe('the sea footer', () => {
  test('shows the sea once its first frame is drawn', async () => {
    const { canvas, calls } = await startInView(false)

    expect(canvas.getAttribute('data-sea')).toBe('ready')
    expect(draws(calls)).toBeGreaterThan(0)
    expect(canvas.width).toBe(600)
    expect(canvas.height).toBe(300)
  })

  test('keeps animating while motion is allowed', async () => {
    const { calls } = await startInView(false)
    const before = draws(calls)
    await settle(5)

    expect(draws(calls)).toBe(before + 10)
  })

  test('draws nothing until it comes near the screen', async () => {
    reduceMotion(false)
    const { gl, calls } = fakeWebGl()
    serveContexts(() => gl)
    const canvas = mountFooter()
    await settle(6)

    expect(draws(calls)).toBe(0)
    expect(pendingFrames.size).toBe(0)
    expect(canvas.getAttribute('data-sea')).toBe('starting')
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
})

describe('with reduced motion', () => {
  test('draws one still frame and then waits', async () => {
    const { canvas, calls } = await startInView(true)
    const still = draws(calls)
    await settle(5)

    expect(canvas.getAttribute('data-sea')).toBe('ready')
    expect(still).toBe(2)
    expect(draws(calls)).toBe(still)
    expect(pendingFrames.size).toBe(0)
  })

  test('redraws once when the theme changes', async () => {
    const { calls } = await startInView(true)
    document.documentElement.classList.add('dark')
    await settle(3)

    expect(draws(calls)).toBe(4)
  })

  test('redraws once when the lab link engages the sea', async () => {
    const { calls } = await startInView(true)
    document
      .querySelector('#sea-footer')
      ?.setAttribute('data-lab-interaction', 'hovered')
    await settle(3)

    expect(draws(calls)).toBe(4)
  })

  test('redraws when the cube is dragged', async () => {
    const { canvas, calls } = await startInView(true)
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', { clientX: 10, clientY: 10 }),
    )
    canvas.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 200, clientY: 10 }),
    )
    await settle(2)

    expect(draws(calls)).toBe(4)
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
    const canvas = mountFooter()

    await settle(1)

    expect(canvas.getAttribute('data-sea')).toBe('retrying')

    await vi.waitFor(
      async () => {
        scrollIntoView(true)
        await settle(2)
        expect(canvas.getAttribute('data-sea')).toBe('ready')
      },
      { timeout: 3000 },
    )
  })

  test('stops drawing when lost and rebuilds when restored', async () => {
    const { canvas, calls, lose, restore } = await startInView(false)
    lose()
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    await settle(1)
    const lost = draws(calls)
    await settle(3)

    expect(canvas.getAttribute('data-sea')).toBe('lost')
    expect(draws(calls)).toBe(lost)
    expect(pendingFrames.size).toBe(0)

    restore()
    canvas.dispatchEvent(new Event('webglcontextrestored'))
    await settle()
    scrollIntoView(true)
    await settle()

    expect(countOf(calls, 'linkProgram')).toBe(4)
    expect(canvas.getAttribute('data-sea')).toBe('ready')
    expect(draws(calls)).toBeGreaterThan(lost)
  })

  test('is released with everything built on it when the footer leaves', async () => {
    const { canvas, calls } = await startInView(false)
    unmount()
    const atUnmount = draws(calls)
    document.documentElement.classList.add('dark')
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', { clientX: 10, clientY: 10 }),
    )
    scrollIntoView(true)
    await settle(3)

    expect(countOf(calls, 'loseContext')).toBe(1)
    expect(countOf(calls, 'deleteProgram')).toBe(2)
    expect(countOf(calls, 'deleteShader')).toBe(3)
    expect(countOf(calls, 'deleteTexture')).toBe(1)
    expect(countOf(calls, 'deleteFramebuffer')).toBe(1)
    expect(intersections).toHaveLength(0)
    expect(pendingFrames.size).toBe(0)
    expect(draws(calls)).toBe(atUnmount)
  })
})
