export const documentElement = (): Element => document.documentElement

export const documentTarget: EventTarget =
  typeof document === 'undefined' ? new EventTarget() : document

export const windowTarget: EventTarget =
  typeof window === 'undefined' ? new EventTarget() : window

export const isConnected = (node: Node) => (): boolean => node.isConnected

export const now = (): number => performance.now()

export const devicePixelRatio = (): number => window.devicePixelRatio

export const requestFrame =
  (callback: (timestamp: number) => () => void) => (): number =>
    window.requestAnimationFrame(timestamp => callback(timestamp)())

export const cancelFrame = (handle: number) => (): void => {
  window.cancelAnimationFrame(handle)
}

export const requestIdle =
  (timeout: number) => (callback: () => void) => (): (() => void) => {
    const requestIdleCallback: typeof window.requestIdleCallback | undefined =
      window.requestIdleCallback
    if (requestIdleCallback !== undefined) {
      const handle = window.requestIdleCallback(() => callback(), { timeout })
      return () => window.cancelIdleCallback(handle)
    }
    const frame = window.requestAnimationFrame(() => callback())
    return () => window.cancelAnimationFrame(frame)
  }

export const addListener =
  (target: EventTarget) =>
  (type: string) =>
  (options: { readonly capture: boolean; readonly passive: boolean }) =>
  (handler: (event: Event) => () => void) =>
  (): (() => void) => {
    const listener = (event: Event): void => handler(event)()
    target.addEventListener(type, listener, options)
    return () => target.removeEventListener(type, listener, options)
  }

export const observeResizeImpl =
  (element: Element) => (onResize: () => void) => (): (() => void) => {
    const observer = new ResizeObserver(() => onResize())
    observer.observe(element)
    return () => observer.disconnect()
  }

export const observeIntersectionImpl =
  (element: Element) =>
  (rootMargin: string) =>
  (onChange: (entries: ReadonlyArray<boolean>) => () => void) =>
  (): (() => void) => {
    const observer = new IntersectionObserver(
      entries => onChange(entries.map(entry => entry.isIntersecting))(),
      { rootMargin },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }
