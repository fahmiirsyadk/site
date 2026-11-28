// Implementasi FFI untuk Site.Post, ditulis sebagai TypeScript supaya `check-ffi` bisa
// memeriksa tipenya penuh. Dipakai lewat `Post.js`; path import dihitung dari
// `ps/src/Site/` dan `ps/output/Site.Post/` (kedalamannya sama, 3 tingkat dari root repo).
// Konstanta situs diambil langsung dari `src/config.ts`, supaya tidak ada salinan kedua.
export { siteName, socialDirectory } from '../../../src/config.ts'

// `Date.parse` JS: NaN untuk tanggal tidak valid, dan dibiarkan merambat.
export const parseDate = (value: string): number => Date.parse(value)

// `Array.prototype.sort` JS pada salinan, supaya perilaku pembanding (termasuk NaN) sama.
export const sortedCopy = <A>(
  compare: (left: A, right: A) => number,
  items: ReadonlyArray<A>,
): ReadonlyArray<A> => [...items].sort(compare)
