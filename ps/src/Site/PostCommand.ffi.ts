// Implementasi FFI untuk Site.PostCommand. Path import dihitung dari `ps/src/Site/` dan
// `ps/output/Site.PostCommand/` (3 tingkat dari root).
import { loadPost } from '../../../src/content.ts'

export const loadPostPromise = (slug: string) => (): Promise<void> =>
  loadPost(slug)
