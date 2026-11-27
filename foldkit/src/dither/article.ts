import { Effect, Exit, Option, Scope } from 'effect'

import { acquireObserver } from './browser'
import { contentScrollSelector, ditheredImageSelector } from './contract'
import { type DitheredRoot, acquireDitheredRoot } from './root'
import { type DitherRenderer, acquireDitherRenderer } from './webgl'

const reachMargin = '100% 0px'
const mountSpacingMilliseconds = 180

type MountedRoot = Readonly<{
  root: DitheredRoot
  scope: Scope.Closeable
}>

const acquireRenderer = (
  articleScope: Scope.Scope,
): Option.Option<DitherRenderer> => {
  const scope = Scope.forkUnsafe(articleScope)
  const exit = Effect.runSync(
    Effect.exit(Scope.provide(acquireDitherRenderer, scope)),
  )
  if (Exit.isSuccess(exit)) {
    return Option.some(exit.value)
  }
  Effect.runSync(Scope.close(scope, Exit.void))
  return Option.none()
}

export const attachDitheredImages = (
  article: Element,
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    const articleScope = yield* Scope.Scope
    const scroller = document.querySelector(contentScrollSelector)
    const observed = new Set<Element>()
    const mounted = new Map<Element, MountedRoot>()
    const waiting = new Set<Element>()
    const mountPass: { timer: Option.Option<number> } = {
      timer: Option.none(),
    }
    const renderer: { current: Option.Option<Option.Option<DitherRenderer>> } =
      { current: Option.none() }

    const sharedRenderer = (): Option.Option<DitherRenderer> => {
      const maybeRenderer = Option.getOrElse(renderer.current, () =>
        acquireRenderer(articleScope),
      )
      renderer.current = Option.some(maybeRenderer)
      return maybeRenderer
    }

    const mountRoot = (element: HTMLElement): void => {
      const maybeRenderer = sharedRenderer()
      const scope = Scope.forkUnsafe(articleScope)
      const root = Effect.runSync(
        Scope.provide(acquireDitheredRoot(element, maybeRenderer), scope),
      )
      mounted.set(element, { root, scope })
      visibility.observe(element)
    }

    const mountNextWaiting = (): void => {
      mountPass.timer = Option.none()
      const next = [...observed].find(
        (element): element is HTMLElement =>
          element instanceof HTMLElement && waiting.has(element),
      )
      if (next !== undefined) {
        waiting.delete(next)
        reach.unobserve(next)
        mountRoot(next)
      }
      scheduleMountPass()
    }

    const scheduleMountPass = (): void => {
      if (Option.isNone(mountPass.timer) && waiting.size > 0) {
        mountPass.timer = Option.some(
          window.setTimeout(mountNextWaiting, mountSpacingMilliseconds),
        )
      }
    }

    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        Option.match(mountPass.timer, {
          onNone: () => undefined,
          onSome: timer => window.clearTimeout(timer),
        })
      }),
    )

    const forget = (element: Element): void => {
      observed.delete(element)
      waiting.delete(element)
      reach.unobserve(element)
      visibility.unobserve(element)
      Option.match(Option.fromNullishOr(mounted.get(element)), {
        onNone: () => undefined,
        onSome: ({ scope }) => {
          mounted.delete(element)
          Effect.runSync(Scope.close(scope, Exit.void))
        },
      })
    }

    const reconcile = (): void => {
      const current = new Set(
        article.querySelectorAll<HTMLElement>(ditheredImageSelector),
      )
      const departed = [...observed].filter(
        element => !(element instanceof HTMLElement && current.has(element)),
      )
      departed.forEach(forget)
      current.forEach(element => {
        if (!observed.has(element)) {
          observed.add(element)
          reach.observe(element)
        }
      })
    }

    const visibility = yield* acquireObserver(
      () =>
        new IntersectionObserver(entries => {
          entries.forEach(({ target, isIntersecting }) => {
            mounted.get(target)?.root.setVisible(isIntersecting)
          })
        }),
    )

    const reach = yield* acquireObserver(
      () =>
        new IntersectionObserver(
          entries => {
            entries.forEach(({ target, isIntersecting }) => {
              if (isIntersecting && !mounted.has(target)) {
                waiting.add(target)
              } else {
                waiting.delete(target)
              }
            })
            scheduleMountPass()
          },
          { root: scroller, rootMargin: reachMargin },
        ),
    )

    const mutations = yield* acquireObserver(
      () => new MutationObserver(reconcile),
    )
    mutations.observe(article, { childList: true, subtree: true })

    reconcile()
  })
