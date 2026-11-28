import { Effect, Exit, Scope } from 'effect'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { attachDitheredImages } from './article'

const articleMarkup = `
  <article>
    <span data-dithered-image="" class="dithered-image">
      <img data-dithered-source="" src="/assets/images/cover.webp" alt="cover">
      <canvas data-dithered-canvas="" aria-hidden="true"></canvas>
    </span>
    <p>body</p>
    <span data-dithered-image="" class="dithered-image dithered-image-inline">
      <img data-dithered-source="" src="/assets/images/power.webp" alt="power">
      <canvas data-dithered-canvas="" aria-hidden="true"></canvas>
    </span>
  </article>
`

const mountArticle = (): HTMLElement => {
  document.body.innerHTML = articleMarkup
  const article = document.querySelector('article')
  if (article === null) {
    throw new Error('article fixture missing')
  }
  article.querySelectorAll('img').forEach(image => {
    Object.defineProperty(image, 'complete', {
      configurable: true,
      value: false,
    })
  })
  return article
}

const rootsIn = (article: Element): ReadonlyArray<HTMLElement> =>
  Array.from(article.querySelectorAll<HTMLElement>('[data-dithered-image]'))

const recordingWebGl = () => {
  const calls: Array<string> = []
  const invocations: Array<{ name: string; args: ReadonlyArray<unknown> }> = []
  const results: Record<string, (...args: ReadonlyArray<unknown>) => unknown> =
    {
      createShader: () => ({}),
      getShaderParameter: () => true,
      createProgram: () => ({}),
      getProgramParameter: () => true,
      createTexture: () => ({}),
      getUniformLocation: () => ({}),
      isContextLost: () => false,
      getExtension: () => ({ loseContext: () => calls.push('loseContext') }),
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
          invocations.push({ name: property, args })
          return property in results ? results[property]?.(...args) : undefined
        }
      },
    },
  )
  return { gl, calls, invocations }
}

const originalGetContext = HTMLCanvasElement.prototype.getContext

const stubContexts = (gl: unknown): void => {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value(this: HTMLCanvasElement, kind: string) {
      return kind === '2d'
        ? {
            canvas: this,
            clearRect: () => undefined,
            drawImage: () => undefined,
          }
        : gl
    },
  })
}

const observers: Array<FakeIntersectionObserver> = []

class FakeIntersectionObserver {
  readonly targets = new Set<Element>()
  readonly options: IntersectionObserverInit | undefined
  readonly callback: IntersectionObserverCallback

  constructor(
    callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    this.callback = callback
    this.options = options
    observers.push(this)
  }

  observe(element: Element): void {
    this.targets.add(element)
  }

  unobserve(element: Element): void {
    this.targets.delete(element)
  }

  disconnect(): void {
    this.targets.clear()
  }
}

const report = (element: Element, isIntersecting: boolean): void => {
  observers
    .filter(observer => observer.targets.has(element))
    .forEach(observer => {
      Reflect.apply(observer.callback, observer, [
        [{ target: element, isIntersecting }],
      ])
    })
}

const mountPassMilliseconds = 180

const waitForMountPasses = (count: number): Promise<void> =>
  new Promise(resolve =>
    setTimeout(resolve, mountPassMilliseconds * count + 40),
  )

// Budget for vi.waitFor. The default second is too short when every test file
// runs at once and the mount timers drift.
const settle = { timeout: 5000 }

// A mounted image is watched by the visibility observer, the one created
// without options (the reach observer has a root margin).
const isMounted = (element: Element): boolean =>
  observers.some(
    observer => observer.options === undefined && observer.targets.has(element),
  )

// Bring images into reach, wait until each one is mounted, then report them
// visible again so the mounted roots hear it. Waiting a fixed number of mount
// passes instead lost the second report when the timers ran late.
const comeIntoView = async (
  elements: ReadonlyArray<Element>,
): Promise<void> => {
  elements.forEach(element => report(element, true))
  await vi.waitFor(() => {
    expect(elements.every(isMounted)).toBe(true)
  }, settle)
  elements.forEach(element => report(element, true))
}

const finishLoading = (image: Element): void => {
  Object.defineProperties(image, {
    complete: { configurable: true, value: true },
    naturalWidth: { configurable: true, value: 800 },
    naturalHeight: { configurable: true, value: 600 },
  })
  image.dispatchEvent(new Event('load'))
}

const sourceOf = (root: Element | undefined): Element => {
  const image = root?.querySelector('img')
  if (image === null || image === undefined) {
    throw new Error('image missing')
  }
  return image
}

let scope: Scope.Closeable

const attach = (article: Element): void => {
  scope = Scope.makeUnsafe()
  Effect.runSync(Scope.provide(attachDitheredImages(article), scope))
}

const detach = (): void => {
  Effect.runSync(Scope.close(scope, Exit.void))
}

beforeEach(() => {
  vi.restoreAllMocks()
  observers.length = 0
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 400, 300),
  )
})

afterEach(() => {
  detach()
  vi.unstubAllGlobals()
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: originalGetContext,
  })
})

const attributesOf = (
  article: Element,
  name: string,
): ReadonlyArray<string | null> =>
  rootsIn(article).map(root => root.getAttribute(name))

describe('without WebGL', () => {
  test('reveals every source image', async () => {
    stubContexts(null)
    const article = mountArticle()
    attach(article)
    await comeIntoView(rootsIn(article))

    expect(attributesOf(article, 'data-dither-fallback')).toEqual([
      'true',
      'true',
    ])
    expect(attributesOf(article, 'data-dither-ready')).toEqual([null, null])
  })
})

describe('images added after the first render', () => {
  test('are mounted and revealed like the first ones', async () => {
    stubContexts(null)
    const article = mountArticle()
    attach(article)
    const slice = document.createElement('div')
    slice.innerHTML = `
      <span data-dithered-image="" class="dithered-image dithered-image-inline">
        <img data-dithered-source="" src="/assets/images/late.webp" alt="late">
        <canvas data-dithered-canvas="" aria-hidden="true"></canvas>
      </span>`
    article.append(slice)

    await vi.waitFor(() => {
      expect(rootsIn(article)).toHaveLength(3)
    }, settle)
    await comeIntoView(rootsIn(article))

    expect(attributesOf(article, 'data-dither-fallback')).toEqual([
      'true',
      'true',
      'true',
    ])
  })
})

describe('mounting', () => {
  test('mounts one image per pause, in page order, whichever came into reach first', async () => {
    stubContexts(null)
    const article = mountArticle()
    attach(article)
    const [cover, inline] = rootsIn(article)
    if (cover === undefined || inline === undefined) {
      throw new Error('roots missing')
    }
    report(inline, true)
    report(cover, true)

    expect(attributesOf(article, 'data-dither-fallback')).toEqual([null, null])

    await waitForMountPasses(1)

    expect(attributesOf(article, 'data-dither-fallback')).toEqual([
      'true',
      null,
    ])

    await waitForMountPasses(1)

    expect(attributesOf(article, 'data-dither-fallback')).toEqual([
      'true',
      'true',
    ])
  })

  test('mounts the cover on time while later slices keep arriving', async () => {
    stubContexts(null)
    const article = mountArticle()
    attach(article)
    const [cover] = rootsIn(article)
    if (cover === undefined) {
      throw new Error('cover missing')
    }
    report(cover, true)
    const arrivals = [0, 60, 120, 180].map(
      delay =>
        new Promise<void>(resolve =>
          setTimeout(() => {
            const slice = document.createElement('p')
            slice.textContent = 'slice'
            article.append(slice)
            resolve()
          }, delay),
        ),
    )
    await Promise.all(arrivals)
    await waitForMountPasses(1)

    expect(cover.getAttribute('data-dither-fallback')).toBe('true')
  })

  test('leaves an image alone that left reach before its turn', async () => {
    stubContexts(null)
    const article = mountArticle()
    attach(article)
    const [cover] = rootsIn(article)
    if (cover === undefined) {
      throw new Error('cover missing')
    }
    report(cover, true)
    report(cover, false)
    await waitForMountPasses(2)

    expect(cover.getAttribute('data-dither-fallback')).toBeNull()
  })
})

describe('with WebGL', () => {
  const mountInView = async () => {
    const recording = recordingWebGl()
    stubContexts(recording.gl)
    const article = mountArticle()
    attach(article)
    await comeIntoView(rootsIn(article))
    return { ...recording, article }
  }

  const ready = (article: Element) =>
    vi.waitFor(() => {
      expect(attributesOf(article, 'data-dither-ready')).toEqual([
        'true',
        'true',
      ])
    }, settle)

  test('covers an image that is still loading', async () => {
    const { article } = await mountInView()
    await ready(article)

    expect(attributesOf(article, 'data-dither-fallback')).toEqual([null, null])
  })

  test('leaves an image out of reach alone', () => {
    const { gl, calls } = recordingWebGl()
    stubContexts(gl)
    const article = mountArticle()
    attach(article)
    rootsIn(article).forEach(root => report(root, false))

    expect(calls).toEqual([])
    expect(attributesOf(article, 'data-dither-initialized')).toEqual([
      null,
      null,
    ])
  })

  test('reveals the source image when its pixels cannot be read', async () => {
    vi.stubGlobal('createImageBitmap', () =>
      Promise.reject(new Error('unreadable')),
    )
    const { article } = await mountInView()
    const [cover] = rootsIn(article)
    finishLoading(sourceOf(cover))

    await vi.waitFor(() => {
      expect(cover?.getAttribute('data-dither-fallback')).toBe('true')
    }, settle)
  })

  test('leaves an image that failed to load to the browser', async () => {
    const { article } = await mountInView()
    await ready(article)
    const [cover] = rootsIn(article)
    sourceOf(cover).dispatchEvent(new Event('error'))
    await new Promise(resolve => setTimeout(resolve, 100))

    expect(cover?.getAttribute('data-dither-fallback')).toBe('true')
    expect(cover?.getAttribute('data-dither-ready')).toBeNull()
  })

  test('draws every image with one context and releases it on unmount', async () => {
    const { article, calls } = await mountInView()
    await ready(article)
    expect(calls.filter(call => call === 'linkProgram')).toHaveLength(1)

    detach()

    expect(calls.filter(call => call === 'deleteTexture')).toHaveLength(3)
    expect(calls.filter(call => call === 'deleteProgram')).toHaveLength(1)
    expect(calls.filter(call => call === 'deleteShader')).toHaveLength(2)
    expect(calls.filter(call => call === 'loseContext')).toHaveLength(1)
    expect(attributesOf(article, 'data-dither-initialized')).toEqual([
      null,
      null,
    ])
    expect(attributesOf(article, 'data-dither-ready')).toEqual([null, null])
  })
})

describe('frame loop', () => {
  type FrameDriver = {
    run: (timestamp: number) => void
    pending: () => number
  }

  const driveFrames = (): FrameDriver => {
    const queue = new Map<number, FrameRequestCallback>()
    let next = 1
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      queue.set(next, callback)
      next += 1
      return next - 1
    })
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => {
      queue.delete(handle)
    })
    return {
      run: timestamp => {
        const due = [...queue.values()]
        queue.clear()
        due.forEach(callback => callback(timestamp))
      },
      pending: () => queue.size,
    }
  }

  const setReducedMotion = (matches: boolean): void => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
  }

  const mountLoaded = async () => {
    const close = vi.fn()
    vi.stubGlobal('createImageBitmap', () => Promise.resolve({ close }))
    const recording = recordingWebGl()
    stubContexts(recording.gl)
    const article = mountArticle()
    attach(article)
    const [cover, inline] = rootsIn(article)
    inline?.remove()
    if (cover === undefined) {
      throw new Error('cover missing')
    }
    await comeIntoView([cover])
    finishLoading(sourceOf(cover))
    await vi.waitFor(() => expect(close).toHaveBeenCalled(), settle)
    const draws = () =>
      recording.calls.filter(call => call === 'drawArrays').length
    return { cover, draws, invocations: recording.invocations }
  }

  const play = (frames: FrameDriver, from: number, to: number): void => {
    for (let timestamp = from; timestamp <= to; timestamp += 50) {
      frames.run(timestamp)
    }
  }

  test('keeps drawing after the reveal while the image is in view', async () => {
    const frames = driveFrames()
    setReducedMotion(false)
    const { draws } = await mountLoaded()
    play(frames, 0, 2000)
    const afterReveal = draws()
    play(frames, 2050, 3000)

    expect(afterReveal).toBeGreaterThan(0)
    expect(draws() - afterReveal).toBeGreaterThanOrEqual(15)
  })

  test('stops while the image is out of view and resumes when it returns', async () => {
    const frames = driveFrames()
    setReducedMotion(false)
    const { cover, draws } = await mountLoaded()
    play(frames, 0, 1500)
    report(cover, false)
    const hiddenAt = draws()
    play(frames, 1550, 2500)

    expect(frames.pending()).toBe(0)
    expect(draws()).toBe(hiddenAt)

    report(cover, true)
    play(frames, 2550, 3000)

    expect(draws()).toBeGreaterThan(hiddenAt)
  })

  test('draws one frame per invalidation under reduced motion', async () => {
    const frames = driveFrames()
    setReducedMotion(true)
    const { draws } = await mountLoaded()
    play(frames, 0, 1000)
    const drawn = draws()
    play(frames, 1050, 3000)

    expect(drawn).toBeGreaterThan(0)
    expect(draws()).toBe(drawn)
    expect(frames.pending()).toBe(0)
  })

  test('marks the image ready once, not on every frame', async () => {
    const frames = driveFrames()
    setReducedMotion(false)
    const { cover } = await mountLoaded()
    const readyWrites: Array<MutationRecord> = []
    const watcher = new MutationObserver(records => {
      readyWrites.push(...records)
    })
    watcher.observe(cover, { attributeFilter: ['data-dither-ready'] })
    play(frames, 0, 1000)
    await Promise.resolve()
    watcher.disconnect()

    expect(cover.getAttribute('data-dither-ready')).toBe('true')
    expect(readyWrites).toHaveLength(1)
  })

  test('skips frames less than 50 ms after the last drawn one', async () => {
    const frames = driveFrames()
    setReducedMotion(false)
    const { draws } = await mountLoaded()
    frames.run(1000)
    frames.run(1050)
    const before = draws()
    frames.run(1070)
    frames.run(1099)

    expect(draws()).toBe(before)

    frames.run(1100)

    expect(draws()).toBe(before + 1)
  })

  test('starts the reveal when the image first comes into view, not at upload', async () => {
    const frames = driveFrames()
    setReducedMotion(false)
    const close = vi.fn()
    vi.stubGlobal('createImageBitmap', () => Promise.resolve({ close }))
    const recording = recordingWebGl()
    stubContexts(recording.gl)
    const article = mountArticle()
    attach(article)
    const [cover, inline] = rootsIn(article)
    inline?.remove()
    if (cover === undefined) {
      throw new Error('cover missing')
    }
    await comeIntoView([cover])
    report(cover, false)
    finishLoading(sourceOf(cover))
    await vi.waitFor(() => expect(close).toHaveBeenCalled(), settle)
    frames.run(3000)
    expect(recording.calls.filter(call => call === 'drawArrays')).toHaveLength(
      0,
    )

    report(cover, true)
    const revealAt = (timestamp: number): unknown => {
      frames.run(timestamp)
      const lastDraw = recording.invocations
        .map(({ name }) => name)
        .lastIndexOf('drawArrays')
      return recording.invocations
        .slice(0, lastDraw)
        .filter(({ name }) => name === 'uniform1f')
        .at(-1)?.args[1]
    }

    expect(revealAt(5000)).toBe(0)
    expect(revealAt(5050)).toBeCloseTo(50 / 900)
  })

  test('draws the next frame with the ink of the new theme', async () => {
    const frames = driveFrames()
    setReducedMotion(false)
    vi.spyOn(
      CSSStyleDeclaration.prototype,
      'getPropertyValue',
    ).mockImplementation(() =>
      document.documentElement.classList.contains('dark')
        ? '#00ff00'
        : '#ff0000',
    )
    const { invocations } = await mountLoaded()
    const inkOfLastFrame = (timestamp: number): ReadonlyArray<unknown> => {
      frames.run(timestamp)
      return (
        invocations.filter(({ name }) => name === 'uniform3f').at(-1)?.args ??
        []
      ).slice(1)
    }

    expect(inkOfLastFrame(1000)).toEqual([1, 0, 0])

    document.documentElement.classList.add('dark')
    await new Promise(resolve => setTimeout(resolve, 20))

    expect(inkOfLastFrame(1100)).toEqual([0, 1, 0])
    document.documentElement.classList.remove('dark')
  })
})

describe('Bayer texture', () => {
  test('uploads the 4x4 threshold matrix', async () => {
    const recording = recordingWebGl()
    stubContexts(recording.gl)
    const article = mountArticle()
    attach(article)
    await comeIntoView(rootsIn(article))
    const upload = recording.invocations.find(
      ({ name, args }) =>
        name === 'texImage2D' && args.length === 9 && args[3] === 4,
    )

    const data = upload?.args[8]

    expect(data instanceof Uint8Array ? Array.from(data) : []).toEqual([
      0, 192, 48, 240, 128, 64, 176, 112, 32, 224, 16, 208, 160, 96, 144, 80,
    ])
  })
})
