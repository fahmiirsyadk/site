export const findPathImpl =
  (selector: string) => (element: Element) => (): SVGPathElement | null => {
    const path = element.querySelector(selector)
    return path instanceof SVGPathElement ? path : null
  }

export const setPathData =
  (value: string) => (path: SVGPathElement) => (): void => {
    path.setAttribute('d', value)
  }

export const pathLengthOf = (path: SVGPathElement) => (): number =>
  path.getTotalLength()

export const revealPath =
  (dash: string) => (offset: string) => (path: SVGPathElement) => (): void => {
    path.style.strokeDasharray = `${dash} ${dash}`
    path.style.strokeDashoffset = offset
    path.style.visibility = 'visible'
  }

export const animatePath =
  (path: SVGPathElement) =>
  (
    keyframes: ReadonlyArray<{
      readonly strokeDashoffset: string
      readonly offset: number
    }>,
  ) =>
  (duration: number) =>
  (easing: string) =>
  (onFinish: () => void) =>
  (): (() => void) => {
    const animation = path.animate([...keyframes], {
      duration,
      easing,
      fill: 'forwards',
    })
    animation.onfinish = () => onFinish()
    return () => {
      animation.onfinish = null
      animation.cancel()
    }
  }

export const randomBelow = (count: number) => (): number =>
  Math.floor(Math.random() * count)
