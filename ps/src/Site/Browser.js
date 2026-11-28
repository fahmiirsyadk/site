// FFI modul Site.Browser. Semuanya di-re-export dari `Browser.ffi.ts` (TypeScript) agar
// tipenya diperiksa penuh oleh check-ffi. Path berlaku dari `ps/src/Site/` maupun
// `ps/output/Site.Browser/`.
export {
  afterPaint,
  fetchJson,
  locationHash,
  matchesMedia,
  revealElement,
  scrollToTop,
  setStorageItem,
  storageItem,
  toggleRootClass,
  writeClipboard,
} from "../../../ps/src/Site/Browser.ffi.ts";
