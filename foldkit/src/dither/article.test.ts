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
          return property in results ? results[property]?.(...args) : undefined
        }
      },
    },
  )
  return { gl, calls }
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

const comeIntoView = (elements: ReadonlyArray<Element>): void => {
  elements.forEach(element => {
    report(element, true)
    report(element, true)
  })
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
  test('reveals every source image', () => {
    stubContexts(null)
    const article = mountArticle()
    attach(article)
    comeIntoView(rootsIn(article))

    expect(attributesOf(article, 'data-dither-fallback')).toEqual([
      'true',
      'true',
    ])
    expect(attributesOf(article, 'data-dither-ready')).toEqual([null, null])
  })
})

describe('with WebGL', () => {
  const mountInView = () => {
    const recording = recordingWebGl()
    stubContexts(recording.gl)
    const article = mountArticle()
    attach(article)
    comeIntoView(rootsIn(article))
    return { ...recording, article }
  }

  const ready = (article: Element) =>
    vi.waitFor(() => {
      expect(attributesOf(article, 'data-dither-ready')).toEqual([
        'true',
        'true',
      ])
    })

  test('covers an image that is still loading', async () => {
    const { article } = mountInView()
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

  test('stops drawing once the image has been revealed', async () => {
    const close = vi.fn()
    vi.stubGlobal('createImageBitmap', () => Promise.resolve({ close }))
    const { article, calls } = mountInView()
    const [cover, inline] = rootsIn(article)
    inline?.remove()
    finishLoading(sourceOf(cover))
    await vi.waitFor(() => expect(close).toHaveBeenCalled())
    await new Promise(resolve => setTimeout(resolve, 900))
    const drawn = calls.filter(call => call === 'drawArrays').length
    await new Promise(resolve => setTimeout(resolve, 200))

    expect(drawn).toBeGreaterThan(0)
    expect(calls.filter(call => call === 'drawArrays')).toHaveLength(drawn)
  })

  test('reveals the source image when its pixels cannot be read', async () => {
    vi.stubGlobal('createImageBitmap', () =>
      Promise.reject(new Error('unreadable')),
    )
    const { article } = mountInView()
    const [cover] = rootsIn(article)
    finishLoading(sourceOf(cover))

    await vi.waitFor(() => {
      expect(cover?.getAttribute('data-dither-fallback')).toBe('true')
    })
  })

  test('leaves an image that failed to load to the browser', async () => {
    const { article } = mountInView()
    await ready(article)
    const [cover] = rootsIn(article)
    sourceOf(cover).dispatchEvent(new Event('error'))
    await new Promise(resolve => setTimeout(resolve, 100))

    expect(cover?.getAttribute('data-dither-fallback')).toBe('true')
    expect(cover?.getAttribute('data-dither-ready')).toBeNull()
  })

  test('draws every image with one context and releases it on unmount', async () => {
    const { article, calls } = mountInView()
    await ready(article)
    expect(calls.filter(call => call === 'linkProgram')).toHaveLength(1)

    detach()

    expect(calls.filter(call => call === 'deleteTexture')).toHaveLength(2)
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
