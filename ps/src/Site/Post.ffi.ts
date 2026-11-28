export { siteName, socialDirectory } from '../../../src/config.ts'

export const parseDate = (value: string): number => Date.parse(value)

export const sortedCopy = <A>(
  compare: (left: A, right: A) => number,
  items: ReadonlyArray<A>,
): ReadonlyArray<A> => [...items].sort(compare)
