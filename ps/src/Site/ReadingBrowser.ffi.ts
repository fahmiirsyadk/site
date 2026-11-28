export const closestImpl =
  (selector: string) => (element: Element) => (): Element | null =>
    element.closest(selector)

export const descendantImpl =
  (selector: string) => (element: Element) => (): Element | null =>
    element.querySelector(selector)

export const scrollTopOf = (element: Element) => (): number => element.scrollTop

export const scrollRangeOf = (element: Element) => (): number =>
  element.scrollHeight - element.clientHeight

const headingLevel = (heading: Element): number => {
  const level = Number(heading.tagName.slice(1))
  return level >= 2 && level <= 4 ? level : 2
}

export const measureGeometry =
  (root: Element) =>
  (prose: Element) =>
  (): {
    readonly scrollTop: number
    readonly scrollHeight: number
    readonly clientHeight: number
    readonly rootTop: number
    readonly headings: ReadonlyArray<{
      readonly id: string
      readonly level: number
      readonly top: number
    }>
  } => ({
    scrollTop: root.scrollTop,
    scrollHeight: root.scrollHeight,
    clientHeight: root.clientHeight,
    rootTop: root.getBoundingClientRect().top,
    headings: Array.from(
      prose.querySelectorAll<HTMLElement>('h2, h3, h4'),
      heading => ({
        id: heading.id,
        level: headingLevel(heading),
        top: heading.getBoundingClientRect().top,
      }),
    ).filter(heading => heading.id !== ''),
  })

export const scrollElementTo =
  (element: Element) => (top: number) => (instant: boolean) => (): void => {
    element.scrollTo({ top, behavior: instant ? 'auto' : 'smooth' })
  }

export const targetContains =
  (element: Element) =>
  (event: Event): boolean =>
    event.target instanceof Node && event.target.contains(element)

export const containsTarget =
  (element: Element) =>
  (event: Event): boolean =>
    event.target instanceof Node && element.contains(event.target)

export const windowTarget: EventTarget =
  typeof window === 'undefined' ? new EventTarget() : window
