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
      getAttribLocation: (_program: unknown, name: unknown) =>
        name === 'a_position' ? 0 : 1,
      createTexture: () => ({}),
      createBuffer: () => ({}),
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

const stubCanvasContext = (context: unknown): void => {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: () => context,
  })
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
})

afterEach(() => {
  detach()
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: originalGetContext,
  })
})

describe('without WebGL', () => {
  test('marks every root as fallback so the source image is revealed', async () => {
    stubCanvasContext(null)
    const article = mountArticle()
    attach(article)
    await vi.waitFor(() => {
      expect(
        rootsIn(article).map(root => root.getAttribute('data-dither-fallback')),
      ).toEqual(['true', 'true'])
    })

    const roots = rootsIn(article)
    roots.forEach(root => {
      expect(root.getAttribute('data-dither-initialized')).toBe('true')
      expect(root.getAttribute('data-dither-fallback')).toBe('true')
      expect(root.getAttribute('data-dither-ready')).toBeNull()
    })
  })
})

describe('with WebGL', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 400, 300),
    )
  })

  test('reports ready once the first frame is drawn', async () => {
    const { gl } = recordingWebGl()
    stubCanvasContext(gl)
    const article = mountArticle()
    attach(article)
    await vi.waitFor(() => {
      expect(
        rootsIn(article).map(root => root.getAttribute('data-dither-ready')),
      ).toEqual(['true', 'true'])
    })

    rootsIn(article).forEach(root => {
      expect(root.getAttribute('data-dither-ready')).toBe('true')
      expect(root.getAttribute('data-dither-fallback')).toBeNull()
    })
  })

  test('reveals the source image when the context is lost and hides the canvas', async () => {
    const { gl } = recordingWebGl()
    stubCanvasContext(gl)
    const article = mountArticle()
    attach(article)
    await vi.waitFor(() => {
      expect(rootsIn(article)[0]?.getAttribute('data-dither-ready')).toBe(
        'true',
      )
    })

    const [cover] = rootsIn(article)
    const canvas = cover?.querySelector('canvas')
    if (canvas === null || canvas === undefined) {
      throw new Error('canvas missing')
    }
    const lost = new Event('webglcontextlost', { cancelable: true })
    canvas.dispatchEvent(lost)

    expect(lost.defaultPrevented).toBe(true)
    expect(cover?.getAttribute('data-dither-fallback')).toBe('true')
    expect(cover?.getAttribute('data-dither-ready')).toBeNull()
  })

  test('releases GL objects, the context, observers and marker attributes on unmount', async () => {
    const { gl, calls } = recordingWebGl()
    stubCanvasContext(gl)
    const disconnect = vi.spyOn(IntersectionObserver.prototype, 'disconnect')
    const article = mountArticle()
    attach(article)
    await vi.waitFor(() => {
      expect(
        rootsIn(article).map(root => root.getAttribute('data-dither-ready')),
      ).toEqual(['true', 'true'])
    })
    expect(calls.filter(call => call === 'createTexture')).toHaveLength(4)
    expect(calls).not.toContain('deleteTexture')

    detach()

    expect(calls.filter(call => call === 'deleteTexture')).toHaveLength(4)
    expect(calls.filter(call => call === 'deleteBuffer')).toHaveLength(4)
    expect(calls.filter(call => call === 'deleteProgram')).toHaveLength(2)
    expect(calls.filter(call => call === 'deleteShader')).toHaveLength(4)
    expect(calls.filter(call => call === 'loseContext')).toHaveLength(2)
    expect(disconnect).toHaveBeenCalled()
    rootsIn(article).forEach(root => {
      expect(root.hasAttribute('data-dither-initialized')).toBe(false)
      expect(root.hasAttribute('data-dither-ready')).toBe(false)
    })
  })
})
