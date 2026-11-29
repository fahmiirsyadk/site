export const scrollElementTo =
  (element: Element) => (top: number) => (instant: boolean) => (): void => {
    element.scrollTo({ top, behavior: instant ? 'auto' : 'smooth' })
  }
