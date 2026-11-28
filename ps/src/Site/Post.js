// FFI modul Site.Post. Semuanya di-re-export dari `Post.ffi.ts` (TypeScript) agar tipenya
// diperiksa penuh oleh check-ffi. Path berlaku dari `ps/src/Site/` maupun `ps/output/Site.Post/`.
export {
  parseDate,
  siteName,
  socialDirectory,
  sortedCopy,
} from "../../../ps/src/Site/Post.ffi.ts";
