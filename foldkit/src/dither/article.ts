import { Effect, Exit, Option, Scope } from 'effect'

import { acquireListener, acquireObserver } from './browser'
import { contentScrollSelector, ditheredImageSelector } from './contract'
import { type VerticalSpan, isOnScreen, isWithinReach } from './layout'
import { type DitheredRoot, acquireDitheredRoot } from './root'

const quietPeriodMilliseconds = 180

type MountedRoot = Readonly<{
  root: DitheredRoot
  scope: Scope.Closeable
}>

const spanOf = (element: Element): VerticalSpan => {
  const rect = element.getBoundingClientRect()
  return { top: rect.top, bottom: rect.bottom }
}

const visibleBox = (): VerticalSpan => {
  const scroller = document.querySelector(contentScrollSelector)
  if (scroller === null) {
    return { top: 0, bottom: window.innerHeight }
  }
  return spanOf(scroller)
}

export const attachDitheredImages = (
  article: Element,
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    const articleScope = yield* Scope.Scope
    const mounted = new Map<Element, MountedRoot>()
    const state: {
      pending: ReadonlyArray<HTMLElement>
      maybeTimer: Option.Option<number>
    } = {
      pending: [],
      maybeTimer: Option.none(),
    }

    const clearWork = (): void => {
      Option.match(state.maybeTimer, {
        onNone: () => undefined,
        onSome: handle => window.clearTimeout(handle),
      })
      state.maybeTimer = Option.none()
    }

    const scheduleWork = (): void => {
      clearWork()
      state.maybeTimer = Option.some(
        window.setTimeout(() => work(), quietPeriodMilliseconds),
      )
    }

    const isDitherRoot = (element: Element): boolean =>
      element.isConnected &&
      article.contains(element) &&
      element.matches(ditheredImageSelector)

    const isReachable = (element: HTMLElement): boolean =>
      isWithinReach(visibleBox(), spanOf(element))

    const mountRoot = (element: HTMLElement): void => {
      const rootScope = Scope.forkUnsafe(articleScope)
      const root = Effect.runSync(
        Scope.provide(acquireDitheredRoot(element, scheduleWork), rootScope),
      )
      mounted.set(element, { root, scope: rootScope })
      root.setVisible(isOnScreen(visibleBox(), spanOf(element)))
    }

    const disposeRoot = (element: Element): void => {
      visibility.unobserve(element)
      Option.match(Option.fromNullishOr(mounted.get(element)), {
        onNone: () => undefined,
        onSome: ({ scope }) => {
          mounted.delete(element)
          Effect.runSync(Scope.close(scope, Exit.void))
        },
      })
    }

    const work = (): void => {
      state.maybeTimer = Option.none()
      const uploading = [...mounted.values()].find(({ root }) =>
        root.hasUploadPending(),
      )
      if (uploading !== undefined) {
        uploading.root.upload()
        scheduleWork()
        return
      }
      const reachable = state.pending.find(isReachable)
      if (reachable !== undefined) {
        state.pending = state.pending.filter(element => element !== reachable)
        mountRoot(reachable)
        scheduleWork()
      }
    }

    const reconcile = (): void => {
      const departed = [...mounted.keys()].filter(
        element => !isDitherRoot(element),
      )
      departed.forEach(disposeRoot)
      state.pending = state.pending.filter(element => {
        const current = isDitherRoot(element)
        if (!current) {
          visibility.unobserve(element)
        }
        return current
      })
      article
        .querySelectorAll<HTMLElement>(ditheredImageSelector)
        .forEach(element => {
          visibility.observe(element)
          if (!mounted.has(element) && !state.pending.includes(element)) {
            state.pending = [...state.pending, element]
          }
        })
      scheduleWork()
    }

    const visibility = yield* acquireObserver(
      () =>
        new IntersectionObserver(entries => {
          entries.forEach(entry => {
            Option.match(Option.fromNullishOr(mounted.get(entry.target)), {
              onNone: () => undefined,
              onSome: ({ root }) => root.setVisible(entry.isIntersecting),
            })
          })
        }),
    )

    yield* Effect.addFinalizer(() => Effect.sync(clearWork))

    const mutations = yield* acquireObserver(
      () => new MutationObserver(() => reconcile()),
    )
    mutations.observe(article, { childList: true, subtree: true })

    yield* acquireListener(document, 'scroll', () => scheduleWork(), true)

    reconcile()
  })
