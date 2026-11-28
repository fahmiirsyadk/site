// Implementasi FFI untuk Site.Browser. Fungsi yang mengembalikan `() => A` adalah
// `Effect A` PureScript: dijalankan saat Effect-nya jalan, bukan saat dipanggil.
// Path import dihitung dari `ps/src/Site/` dan `ps/output/Site.Browser/` (3 tingkat dari root).
export { afterPaint } from '../../../src/paint.ts'

export const matchesMedia = (query: string) => (): boolean =>
  window.matchMedia(query).matches

export const storageItem = (key: string) => (): string | null =>
  localStorage.getItem(key)

export const setStorageItem = (key: string, value: string) => (): void => {
  localStorage.setItem(key, value)
}

export const toggleRootClass = (name: string, on: boolean) => (): void => {
  document.documentElement.classList.toggle(name, on)
}

export const locationHash = (): string => window.location.hash

export const scrollToTop = (selector: string) => (): void => {
  document
    .querySelector<HTMLElement>(selector)
    ?.scrollTo({ top: 0, left: 0, behavior: 'instant' })
}

export const revealElement = (id: string) => (): void => {
  const target = document.getElementById(id)
  target?.scrollIntoView({ block: 'start' })
  target?.focus({ preventScroll: true })
}

export const writeClipboard = (text: string) => (): Promise<void> =>
  navigator.clipboard.writeText(text)

export const fetchJson = (url: string) => async (): Promise<unknown> => {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`${url} responded with ${response.status}`)
  }
  const body: unknown = await response.json()
  return body
}
