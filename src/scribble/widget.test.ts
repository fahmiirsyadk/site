import { Effect, Exit, Fiber, Scope } from 'effect'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { attachScribble } from '../../ps/output/Site.ScribbleWidget/index.js'
import {
  scribbleCycleMilliseconds,
  scribbleEasing,
  scribbleVariants,
} from './plan'

type FakeAnimation = {
  keyframes: ReadonlyArray<Keyframe>
  options: KeyframeAnimationOptions
  onfinish: (() => void) | null
  cancelled: boolean
  cancel: () => void
}

const animations: Array<FakeAnimation> = []
const totalLength = 240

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

const nextTask = (): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, 0))

const idleCallbacks: Array<IdleRequestCallback> = []

const becomeIdle = async (): Promise<void> => {
  idleCallbacks
    .splice(0)
    .forEach(callback =>
      callback({ didTimeout: false, timeRemaining: () => 50 }),
    )
  await nextTask()
}

let scope: Scope.Closeable
let mounted: Fiber.Fiber<void>

const attach = async (container: Element): Promise<void> => {
  scope = Scope.makeUnsafe()
  mounted = Effect.runFork(Scope.provide(attachScribble(container), scope))
  await nextTask()
}

const mountScribble = async (
  { idle }: { idle: boolean } = { idle: true },
): Promise<SVGPathElement> => {
  document.body.innerHTML = `
    <span data-random-scribble="true" class="thinking-scribble">
      <span class="thinking-scribble-text">thinking about</span>
      <svg viewBox="0 0 132 72"><path data-random-scribble-path="true" d="${scribbleVariants[0]}"></path></svg>
    </span>
  `
  const container = document.querySelector('[data-random-scribble]')
  const path = document.querySelector('path')
  if (container === null || !(path instanceof SVGPathElement)) {
    throw new Error('scribble fixture missing')
  }
  await attach(container)
  if (idle) {
    await becomeIdle()
  }
  return path
}

const unmount = async (): Promise<void> => {
  await Effect.runPromise(Fiber.interrupt(mounted))
  await Effect.runPromise(Scope.close(scope, Exit.void))
}

const finishCurrent = async (): Promise<void> => {
  animations.at(-1)?.onfinish?.()
  await nextTask()
}

const running = (): ReadonlyArray<FakeAnimation> =>
  animations.filter(animation => !animation.cancelled)

beforeEach(() => {
  animations.length = 0
  idleCallbacks.length = 0
  vi.restoreAllMocks()
  vi.stubGlobal('requestIdleCallback', (callback: IdleRequestCallback) =>
    idleCallbacks.push(callback),
  )
  vi.stubGlobal('cancelIdleCallback', () => undefined)
  Object.defineProperty(SVGPathElement.prototype, 'getTotalLength', {
    configurable: true,
    value: () => totalLength,
  })
  Object.defineProperty(SVGPathElement.prototype, 'animate', {
    configurable: true,
    value: (
      keyframes: ReadonlyArray<Keyframe>,
      options: KeyframeAnimationOptions,
    ) => {
      const animation: FakeAnimation = {
        keyframes,
        options,
        onfinish: null,
        cancelled: false,
        cancel: () => {
          animation.cancelled = true
        },
      }
      animations.push(animation)
      return animation
    },
  })
})

afterEach(async () => {
  await unmount()
  vi.unstubAllGlobals()
})

describe('the scribble', () => {
  test('waits for the browser to be idle before it draws', async () => {
    reduceMotion(false)
    const path = await mountScribble({ idle: false })

    expect(running()).toHaveLength(0)
    expect(path.style.visibility).toBe('')

    await becomeIdle()

    expect(running()).toHaveLength(1)
  })

  test('draws one of its variants around the words', async () => {
    reduceMotion(false)
    const path = await mountScribble()
    expect(scribbleVariants).toContain(path.getAttribute('d'))
    expect(path.style.visibility).toBe('visible')
    expect(path.style.strokeDasharray).toBe(`${totalLength} ${totalLength}`)
    expect(running()).toHaveLength(1)
    expect(animations[0]?.options).toEqual({
      duration: scribbleCycleMilliseconds,
      easing: scribbleEasing,
      fill: 'forwards',
    })
  })

  test('starts each new cycle with a different variant once the last one finishes', async () => {
    reduceMotion(false)
    const path = await mountScribble()
    const drawn = [path.getAttribute('d')]
    await finishCurrent()
    drawn.push(path.getAttribute('d'))
    await finishCurrent()
    drawn.push(path.getAttribute('d'))
    expect(animations).toHaveLength(3)
    expect(drawn[1]).not.toBe(drawn[0])
    expect(drawn[2]).not.toBe(drawn[1])
  })

  test('stops for good when it leaves the page', async () => {
    reduceMotion(false)
    await mountScribble()
    const current = animations[0]
    await unmount()
    expect(current?.cancelled).toBe(true)
    expect(current?.onfinish).toBeNull()
    expect(animations).toHaveLength(1)
  })
})

describe('with reduced motion', () => {
  test('shows one variant fully drawn and never animates', async () => {
    reduceMotion(true)
    const path = await mountScribble()
    expect(scribbleVariants).toContain(path.getAttribute('d'))
    expect(path.style.visibility).toBe('visible')
    expect(path.style.strokeDashoffset).toBe('0')
    expect(animations).toHaveLength(0)
  })
})

describe('without a path to draw', () => {
  test('does nothing', async () => {
    reduceMotion(false)
    document.body.innerHTML = '<span data-random-scribble="true"></span>'
    const container = document.querySelector('span')
    if (container === null) {
      throw new Error('fixture missing')
    }
    await attach(container)
    expect(animations).toHaveLength(0)
  })
})
