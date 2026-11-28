import { loadPost } from '#app/content.ts'

export const loadPostPromise = (slug: string) => (): Promise<void> =>
  loadPost(slug)
