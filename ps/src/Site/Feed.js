// FFI modul Site.Feed. Semuanya di-re-export dari `Feed.ffi.ts` (TypeScript) agar tipenya
// diperiksa penuh oleh check-ffi; konstanta dan rute diambil dari `src/config.ts` dan
// `src/route.ts` lewat file itu. Path berlaku dari `ps/src/Site/` maupun `ps/output/Site.Feed/`.
export {
  feedPath,
  siteDescription,
  siteName,
  siteUrl,
  sitemapPath,
  postCanonical,
  siteCanonicals,
  feedDate,
  sortedCopy,
} from "../../../ps/src/Site/Feed.ffi.ts";
