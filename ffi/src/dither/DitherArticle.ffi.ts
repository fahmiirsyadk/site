type Entry = { readonly target: Element; readonly isIntersecting: boolean }

type Observer = {
  readonly observe: (element: Element) => () => void
  readonly unobserve: (element: Element) => () => void
  readonly disconnect: () => void
}

type SubtreeObserver = {
  readonly observe: (element: Element) => () => void
  readonly disconnect: () => void
}

const toEntry = (entry: IntersectionObserverEntry): Entry => ({
  target: entry.target,
  isIntersecting: entry.isIntersecting,
})

const intersectionRecord = (observer: IntersectionObserver): Observer => ({
  observe: element => () => {
    observer.observe(element)
  },
  unobserve: element => () => {
    observer.unobserve(element)
  },
  disconnect: () => {
    observer.disconnect()
  },
})

export const sameElement =
  (left: Element) =>
  (right: Element): boolean =>
    left === right

export const queryAllWithin =
  (selector: string) => (element: Element) => (): ReadonlyArray<Element> => [
    ...element.querySelectorAll(selector),
  ]

export const newVisibilityObserver =
  (onEntries: (entries: ReadonlyArray<Entry>) => () => void) => (): Observer =>
    intersectionRecord(
      new IntersectionObserver(entries => {
        onEntries(entries.map(toEntry))()
      }),
    )

export const newReachObserver =
  (root: Element | null) =>
  (rootMargin: string) =>
  (onEntries: (entries: ReadonlyArray<Entry>) => () => void) =>
  (): Observer =>
    intersectionRecord(
      new IntersectionObserver(
        entries => {
          onEntries(entries.map(toEntry))()
        },
        { root, rootMargin },
      ),
    )

export const newSubtreeObserver =
  (onMutation: () => void) => (): SubtreeObserver => {
    const observer = new MutationObserver(() => {
      onMutation()
    })
    return {
      observe: element => () => {
        observer.observe(element, { childList: true, subtree: true })
      },
      disconnect: () => {
        observer.disconnect()
      },
    }
  }

export const setTimer =
  (milliseconds: number) => (callback: () => void) => (): number =>
    window.setTimeout(() => {
      callback()
    }, milliseconds)

export const clearTimer = (handle: number) => (): void => {
  window.clearTimeout(handle)
}
