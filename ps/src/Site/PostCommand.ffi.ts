import { loadPost } from '../../../src/content.ts'

export const loadPostPromise = (slug: string) => (): Promise<void> =>
  loadPost(slug)
