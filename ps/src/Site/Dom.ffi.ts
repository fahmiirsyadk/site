export const elementNode = (element: Element): Node => element

export const elementTarget = (element: Element): EventTarget => element

export const canvasElement = (canvas: HTMLCanvasElement): Element => canvas

export const imageTarget = (image: HTMLImageElement): EventTarget => image

export const documentElement = (): Element => document.documentElement

export const documentTarget: EventTarget =
  typeof document === 'undefined' ? new EventTarget() : document

export const toCanvasImpl = (element: Element): HTMLCanvasElement | null =>
  element instanceof HTMLCanvasElement ? element : null

export const isConnected = (node: Node) => (): boolean => node.isConnected

export const now = (): number => performance.now()

export const devicePixelRatio = (): number => window.devicePixelRatio

export const isDocumentVisible = (): boolean =>
  document.visibilityState === 'visible'

export const boundingSize =
  (element: Element) =>
  (): { readonly width: number; readonly height: number } => {
    const { width, height } = element.getBoundingClientRect()
    return { width, height }
  }

export const attributeImpl =
  (name: string) => (element: Element) => (): string | null =>
    element.getAttribute(name)

export const setAttribute =
  (name: string) => (value: string) => (element: Element) => (): void => {
    element.setAttribute(name, value)
  }

export const querySelectorImpl = (selector: string) => (): Element | null =>
  document.querySelector(selector)

export const preventDefault = (event: Event) => (): void => {
  event.preventDefault()
}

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

export const observeAttributesImpl =
  (element: Element) =>
  (names: ReadonlyArray<string>) =>
  (onChange: () => void) =>
  (): (() => void) => {
    const observer = new MutationObserver(() => onChange())
    observer.observe(element, { attributeFilter: [...names] })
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
